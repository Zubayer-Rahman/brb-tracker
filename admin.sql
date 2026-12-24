begin;
alter table users add column if not exists is_admin boolean not null default false;

create or replace function brb_board(t uuid) returns jsonb language plpgsql security definer set search_path=public as $$
declare u uuid:=brb_uid(t); begin
  return jsonb_build_object('me',u,'admin',(select is_admin from users where id=u),
    'now',extract(epoch from now())*1000,'users',(
    select jsonb_object_agg(x.id, jsonb_build_object('name',x.name,'team',x.team,'company',x.company,
      'reports',x.reports,'manager',x.manager,'shift',x.shift,'admin',x.is_admin,'breaks',coalesce((
        select jsonb_agg(jsonb_build_array(extract(epoch from b.started)*1000,
          coalesce(extract(epoch from b.ended)*1000,0)) order by b.started)
        from breaks b where b.user_id=x.id and (b.ended is null or b.started>now()-interval '35 days')),'[]'::jsonb)))
    from users x)); end $$;

create or replace function brb_delete_user(t uuid, target uuid) returns void language plpgsql security definer set search_path=public as $$
declare u uuid:=brb_uid(t); begin
  if not exists(select 1 from users where id=u and is_admin) then raise exception 'Admins only'; end if;
  if exists(select 1 from users where id=target and is_admin) then raise exception 'Admin accounts cannot be removed here'; end if;
  delete from sessions where user_id=target;
  delete from breaks where user_id=target;
  delete from users where id=target;
end $$;

grant execute on function brb_delete_user(uuid,uuid) to anon;
commit;

-- Make yourself the admin: put your exact virtual name here
update users set is_admin=true where lower(name)=lower('Ted Williams');
