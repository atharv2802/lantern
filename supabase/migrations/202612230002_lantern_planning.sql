-- Plan a wish for any day, keep a line about it afterwards, and hear about it in the morning.
alter table lantern.wishes add column memory text not null default '' check (length(memory)<=100);
-- News without an actor is for both people.
alter table lantern.news alter column actor drop not null;

-- On the first weekend of a month (Friday to Sunday), one thing they both wanted long ago.
-- It is a different one each month.
create function lantern.nudge(on_day date) returns uuid language sql stable set search_path='' as $$
  with waiting as (
    select id, row_number() over (order by added_at,id)-1 as place, count(*) over () as total
      from lantern.wishes where done_on is null and cardinality(wants)>1
        and coalesce(plan_on,'-infinity')<on_day and added_at < on_day-60
  )
  select id from waiting, (select (extract(dow from on_day)::int+2)%7 as since_friday) d
    where place = extract(month from on_day)::int%total
      and since_friday<=2 and extract(day from on_day-since_friday)<=7
$$;

-- Once each morning: what is planned for today, and on a Friday perhaps an idea for the weekend.
create function lantern.morning(on_day date default lantern.today()) returns void language sql set search_path='' as $$
  insert into lantern.news(said,wish)
    select 'Today is the day',name from lantern.wishes where done_on is null and plan_on=on_day
    union all
    select 'This weekend?',name from lantern.wishes where id=lantern.nudge(on_day) and extract(dow from on_day)=5
$$;

create or replace function public.lantern() returns jsonb language plpgsql security definer set search_path='' as $$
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
      'nudge',lantern.nudge(lantern.today()),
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

drop function public.lantern_act(uuid,text,date);
create function public.lantern_act(target uuid, action text, day date default null, words text default null) returns void
language plpgsql security definer set search_path='' as $$
declare
  actor uuid := tandem.member();
  w lantern.wishes;
begin
  select * into w from lantern.wishes where id=target for update;
  if not found then raise exception 'This wish is gone' using errcode='P0002'; end if;
  if (action in ('want','plan','unplan','done','pass','not_there')) and w.done_on is not null then
    raise exception 'Already done' using errcode='P0002';
  end if;
  if action='want' then
    if actor=any(w.wants) then return; end if;
    update lantern.wishes set wants=wants||actor where id=target;
    perform lantern.tell(actor,'wants it too',w.name);
  elsif action='pass' then
    update lantern.wishes set wants=array_remove(wants,actor) where id=target and cardinality(wants)>1;
  elsif action='plan' then
    -- Without a day, it is for tonight. A day can hold more than one plan: dinner, then a film.
    day := coalesce(day,lantern.today());
    if day not between lantern.today() and lantern.today()+730 then raise exception 'Choose a day from today'; end if;
    if day=w.plan_on then return; end if;
    update lantern.wishes set plan_on=day,
      wants=case when actor=any(wants) then wants else wants||actor end where id=target;
    perform lantern.tell(actor,case when day=lantern.today() then 'picked tonight'
      else 'picked '||to_char(day,'FMDy FMDD Mon') end,w.name);
  elsif action='unplan' then
    update lantern.wishes set plan_on=null where id=target;
  elsif action='done' then
    if day is null or day not between '1900-01-01' and lantern.today() then raise exception 'Choose a day up to today'; end if;
    update lantern.wishes set done_on=day,plan_on=null,memory=trim(coalesce(words,memory)),
      wants=array(select id from tandem.members order by id) where id=target;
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

-- The day is when they did it, or, for an open wish, when they plan to.
drop function public.lantern_edit(uuid,text,text,text,date);
create function public.lantern_edit(target uuid, title text, sort text, detail text, day date default null, words text default null)
returns void language plpgsql security definer set search_path='' as $$
declare w lantern.wishes;
begin
  perform tandem.member();
  update lantern.wishes set name=trim(regexp_replace(title,'\s+',' ','g')),kind=sort,note=trim(coalesce(detail,'')),
    memory=trim(coalesce(words,memory)) where id=target returning * into w;
  if not found then raise exception 'This wish is gone' using errcode='P0002'; end if;
  if w.done_on is null then
    -- A day that has passed is asked about, so an edit leaves it alone.
    if day is not null then perform public.lantern_act(target,'plan',day);
    elsif w.plan_on>=lantern.today() then perform public.lantern_act(target,'unplan'); end if;
  else
    if day>lantern.today() then raise exception 'Choose a day up to today'; end if;
    update lantern.wishes set done_on=coalesce(day,done_on) where id=target;
  end if;
end $$;

create or replace function public.lantern_news() returns jsonb language sql security definer set search_path='' as $$
  with fresh as (delete from lantern.news returning actor,said,wish)
  select coalesce(jsonb_agg(jsonb_build_object('said',f.said,'wish',f.wish,
      'device',jsonb_build_object('endpoint',d.endpoint,'keys',d.keys))),'[]')
    from fresh f join lantern.devices d on d.member is distinct from f.actor
$$;

revoke all on function lantern.nudge(date),lantern.morning(date),public.lantern_act(uuid,text,date,text),
  public.lantern_edit(uuid,text,text,text,date,text) from public,anon,authenticated;
grant execute on function public.lantern_act(uuid,text,date,text),
  public.lantern_edit(uuid,text,text,text,date,text) to authenticated;
