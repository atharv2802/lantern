-- Lantern shares one Supabase project with Tandem: the same two people and the same sign-in.
-- Its own data lives in this schema. From Tandem it reads only the members, and the shop
-- and date of payments, to ask "Were you both there?".
create schema lantern;
revoke all on schema lantern from public, anon, authenticated;

-- "Mango Tree Café", "mango  tree cafe" and "MANGO-TREE CAFE" are one place.
-- keyOf in src/data.ts does the same. A test keeps the two in step.
create function lantern.name_key(name text) returns text language sql immutable set search_path='' as $$
  select coalesce(nullif(regexp_replace(replace(lower(regexp_replace(
      normalize(name,NFKD),'[\u0300-\u036f]','','g')),'&','and'),
      '[][\s!"#$%''()*+,./:;<=>?@\\^_`{|}~’‘“”•·–—-]+','','g'),''),lower(trim(name)))
$$;

create table lantern.wishes (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(name) between 1 and 80 and name !~* 'https?://'),
  kind text not null check (kind in ('Eat','Watch','Go','Buy')),
  note text not null default '' check (length(note)<=120),
  wants uuid[] not null check (cardinality(wants)>0), -- who would like it
  added_at timestamptz not null default now(),
  plan_on date, -- the evening they picked it for
  done_on date,
  asked_on date -- the last payment they said was not a visit together
);
-- One open wish per place, even when both add it in the same moment.
create unique index wishes_key on lantern.wishes(kind,lantern.name_key(name)) where done_on is null;

-- Phones that want to hear from the other person. Only real push services are allowed,
-- because the server posts to these addresses.
create table lantern.devices (
  endpoint text primary key check (length(endpoint)<1000 and
    endpoint ~ '^https://(web\.push\.apple\.com|fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com)/'),
  member uuid not null references tandem.members on delete cascade,
  keys jsonb not null
);
create table lantern.news (
  id bigint generated always as identity primary key,
  actor uuid not null references tandem.members on delete cascade,
  said text not null,
  wish text not null
);
alter table lantern.wishes enable row level security;
alter table lantern.devices enable row level security;
alter table lantern.news enable row level security;
revoke all on all tables in schema lantern from public, anon, authenticated;

create function lantern.today() returns date language sql stable set search_path='' as $$
  select (now() at time zone 'Asia/Kolkata')::date
$$;
create function lantern.tell(actor uuid, said text, wish text) returns void language sql set search_path='' as $$
  insert into lantern.news(actor,said,wish) select actor,m.name||' '||said,wish from tandem.members m where m.id=actor
$$;

-- Tables stay private. Every function below first checks who is signed in.
create function public.lantern() returns jsonb language plpgsql security definer set search_path='' as $$
declare actor uuid := tandem.member();
begin
  return (
    with paid as materialized (
      select lantern.name_key(e.merchant) as shop, e.paid_at from tandem.entries e
        where e.kind='Expense' and e.paid_at >= (
          select min(added_at) at time zone 'Asia/Kolkata' from lantern.wishes where done_on is null)
    )
    select jsonb_build_object(
      'me',actor,
      'members',(select jsonb_agg(jsonb_build_object('id',m.id,'name',m.name) order by m.name,m.id) from tandem.members m),
      'wishes',coalesce(jsonb_agg(to_jsonb(w)-'asked_on'||jsonb_build_object('paid_on',(
        -- Shops often print more than the name, as in MANGO TREE CAFE PVT LTD.
        select max(p.paid_at)::date from paid p where w.done_on is null
          and p.paid_at >= w.added_at at time zone 'Asia/Kolkata'
          and p.paid_at::date > coalesce(w.asked_on,'-infinity')
          and length(lantern.name_key(w.name))>=4 and starts_with(p.shop,lantern.name_key(w.name))
      )) order by w.added_at desc,w.id),'[]'))
    from lantern.wishes w
  );
end $$;

-- Wishing for something already on the list is a "me too".
create function public.lantern_add(title text, sort text, detail text) returns uuid
language plpgsql security definer set search_path='' as $$
declare
  actor uuid := tandem.member();
  label text := trim(regexp_replace(title,'\s+',' ','g'));
  target uuid;
begin
  insert into lantern.wishes(name,kind,note,wants) values(label,sort,trim(coalesce(detail,'')),array[actor])
    on conflict (kind,lantern.name_key(name)) where done_on is null do nothing returning id into target;
  if found then
    perform lantern.tell(actor,'would like',label);
    return target;
  end if;
  select id into target from lantern.wishes
    where kind=sort and lantern.name_key(name)=lantern.name_key(label) and done_on is null;
  perform public.lantern_act(target,'want');
  return target;
end $$;

create function public.lantern_act(target uuid, action text, day date default null) returns void
language plpgsql security definer set search_path='' as $$
declare
  actor uuid := tandem.member();
  w lantern.wishes;
begin
  select * into w from lantern.wishes where id=target for update;
  if not found then raise exception 'This wish is gone' using errcode='P0002'; end if;
  if (action in ('want','plan','done','pass','not_there')) and w.done_on is not null then
    raise exception 'Already done' using errcode='P0002';
  end if;
  if action='want' then
    if actor=any(w.wants) then return; end if;
    update lantern.wishes set wants=wants||actor where id=target;
    perform lantern.tell(actor,'wants it too',w.name);
  elsif action='pass' then
    update lantern.wishes set wants=array_remove(wants,actor) where id=target and cardinality(wants)>1;
  elsif action='plan' then
    update lantern.wishes set plan_on=null where plan_on is not null and id<>target;
    update lantern.wishes set plan_on=lantern.today(),
      wants=case when actor=any(wants) then wants else wants||actor end where id=target;
    perform lantern.tell(actor,'picked tonight',w.name);
  elsif action='done' then
    if day is null or day not between '1900-01-01' and lantern.today() then raise exception 'Choose a day up to today'; end if;
    update lantern.wishes set done_on=day,plan_on=null,wants=array(select id from tandem.members order by id) where id=target;
    perform lantern.tell(actor,'says you did it',w.name);
  elsif action='undo' then
    -- The payment that ticked it off should not ask again.
    update lantern.wishes set asked_on=greatest(asked_on,done_on),done_on=null where id=target;
  elsif action='not_there' then
    update lantern.wishes set asked_on=greatest(asked_on,day) where id=target;
  elsif action='delete' then
    delete from lantern.wishes where id=target and (done_on is not null or wants=array[actor]);
    if not found then raise exception 'The other person wants this' using errcode='P0002'; end if;
  else
    raise exception 'Unknown action';
  end if;
end $$;

create function public.lantern_edit(target uuid, title text, sort text, detail text, day date default null) returns void
language plpgsql security definer set search_path='' as $$
begin
  perform tandem.member();
  if day > lantern.today() then raise exception 'Choose a day up to today'; end if;
  update lantern.wishes set name=trim(regexp_replace(title,'\s+',' ','g')),kind=sort,note=trim(coalesce(detail,'')),
    done_on=case when done_on is null then null else coalesce(day,done_on) end where id=target;
  if not found then raise exception 'This wish is gone' using errcode='P0002'; end if;
end $$;

-- Without keys, the phone stops hearing about wishes.
create function public.lantern_device(address text, secrets jsonb) returns void
language plpgsql security definer set search_path='' as $$
declare actor uuid := tandem.member();
begin
  if secrets is null then
    delete from lantern.devices where endpoint=address and member=actor;
  else
    insert into lantern.devices values(address,actor,secrets)
      on conflict(endpoint) do update set member=actor,keys=secrets;
  end if;
end $$;

-- Each piece of news is handed out once, to everyone except the person who made it.
create function public.lantern_news() returns jsonb language sql security definer set search_path='' as $$
  with fresh as (delete from lantern.news returning actor,said,wish)
  select coalesce(jsonb_agg(jsonb_build_object('said',f.said,'wish',f.wish,
      'device',jsonb_build_object('endpoint',d.endpoint,'keys',d.keys))),'[]')
    from fresh f join lantern.devices d on d.member<>f.actor
$$;
-- For a phone that has removed Lantern.
create function public.lantern_drop_device(address text) returns void language sql security definer set search_path='' as $$
  delete from lantern.devices where endpoint=address
$$;

revoke all on all functions in schema lantern from public,anon,authenticated;
revoke all on function public.lantern(),public.lantern_add(text,text,text),public.lantern_act(uuid,text,date),
  public.lantern_edit(uuid,text,text,text,date),public.lantern_device(text,jsonb),
  public.lantern_news(),public.lantern_drop_device(text) from public,anon,authenticated;
grant execute on function public.lantern(),public.lantern_add(text,text,text),public.lantern_act(uuid,text,date),
  public.lantern_edit(uuid,text,text,text,date),public.lantern_device(text,jsonb) to authenticated;
grant execute on function public.lantern_news(),public.lantern_drop_device(text) to service_role;
