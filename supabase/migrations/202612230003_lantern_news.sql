-- Supabase refuses a delete without a condition when it comes through the API, so this one says "true".
create or replace function public.lantern_news() returns jsonb language sql security definer set search_path='' as $$
  with fresh as (delete from lantern.news where true returning actor,said,wish)
  select coalesce(jsonb_agg(jsonb_build_object('said',f.said,'wish',f.wish,
      'device',jsonb_build_object('endpoint',d.endpoint,'keys',d.keys))),'[]')
    from fresh f join lantern.devices d on d.member is distinct from f.actor
$$;
