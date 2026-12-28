begin;
alter table users add column if not exists photo text not null default '';

create or replace function brb_photo(t uuid, img text, target uuid default null)
returns void language plpgsql security definer set search_path=public as $$
declare me uuid:=brb_uid(t); begin
  if target is not null and target<>me and not exists(select 1 from users where id=me and is_admin) then raise exception 'Admins only'; end if;
  if img<>'' and (length(img)>60000 or img !~ '^data:image/jpeg;base64,[A-Za-z0-9+/=]+$') then raise exception 'That picture cannot be used'; end if;
  update users set photo=img where id=coalesce(target,me);
end $$;

create or replace function brb_photos(t uuid) returns jsonb language plpgsql security definer set search_path=public as $$
declare me users; begin
  select * into me from users where id=brb_uid(t);
  return (select coalesce(jsonb_object_agg(u.id,u.photo),'{}') from users u where u.photo<>'' and (me.is_admin or u.id=me.id or
    (me.approved and u.approved and lower(u.team)=lower(me.team) and lower(u.company)=lower(me.company))));
end $$;
grant execute on function brb_photo(uuid,text,uuid), brb_photos(uuid) to anon;
commit;
