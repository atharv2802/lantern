-- One photo for each thing they did. The picture is in a private Cloudflare R2 bucket, and only
-- its random name is here. functions/photos/[id].ts asks these two before it touches a picture.
alter table lantern.wishes add column photo text not null default '' check (photo ~ '^([0-9a-f-]{36})?$');

-- Puts a photo on a wish, or takes it off, and says which one was there before.
create function public.lantern_photo(target uuid, image text) returns text
language plpgsql security definer set search_path='' as $$
declare w lantern.wishes;
begin
  perform tandem.member();
  select * into w from lantern.wishes where id=target for update;
  if not found or (image<>'' and w.done_on is null) then
    raise exception 'This wish has changed' using errcode='P0002';
  end if;
  update lantern.wishes set photo=image where id=target;
  return w.photo;
end $$;

-- Members only. Whether a wish still has this photo.
create function public.lantern_has_photo(image text) returns boolean
language plpgsql security definer set search_path='' as $$
begin
  perform tandem.member();
  return exists(select 1 from lantern.wishes where photo=image and image<>'');
end $$;

revoke all on function public.lantern_photo(uuid,text),public.lantern_has_photo(text) from public,anon,authenticated;
grant execute on function public.lantern_photo(uuid,text),public.lantern_has_photo(text) to authenticated;
