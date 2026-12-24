begin;
alter table users add column if not exists is_admin boolean not null default false;
create table if not exists flags(id bigserial primary key, user_id uuid not null references users(id) on delete cascade,
  note text not null, by_name text not null, at timestamptz not null default now());
create table if not exists audit(id bigserial primary key, by_name text not null, action text not null,
  target text not null, at timestamptz not null default now());
alter table flags enable row level security;
alter table audit enable row level security;

create or replace function brb_admin(t uuid, act text, target uuid default null, p jsonb default '{}')
returns jsonb language plpgsql security definer set search_path=public,extensions as $$
declare u uuid:=brb_uid(t); who text; tn text; begin
  select name into who from users where id=u and is_admin;
  if who is null then raise exception 'Admins only'; end if;
  select name into tn from users where id=target;
  if act not in ('data','add') and tn is null then raise exception 'Choose an employee first'; end if;
  if act='add' then
    if coalesce(trim(p->>'name'),'')='' or length(coalesce(p->>'pass',''))<6 then raise exception 'Name and a 6+ character password are required'; end if;
    insert into users(name,pass_hash,team,company,reports,manager,shift) values(trim(p->>'name'),crypt(p->>'pass',gen_salt('bf')),
      p->>'team',p->>'company',p->>'reports',p->>'manager',p->>'shift'); tn:=trim(p->>'name');
  elsif act='flag' then
    if coalesce(trim(p->>'note'),'')='' then raise exception 'Write a reason for the flag'; end if;
    insert into flags(user_id,note,by_name) values(target,trim(p->>'note'),who);
  elsif act='unflag' then delete from flags where user_id=target;
  elsif act='end' then update breaks set ended=now() where user_id=target and ended is null;
  elsif act='reset' then
    if length(coalesce(p->>'pass',''))<6 then raise exception 'New password needs 6+ characters'; end if;
    update users set pass_hash=crypt(p->>'pass',gen_salt('bf')) where id=target;
    delete from sessions where user_id=target;
  elsif act='remove' then
    if exists(select 1 from users where id=target and is_admin) then raise exception 'Admins cannot be removed here'; end if;
    delete from sessions where user_id=target;
    delete from breaks where user_id=target;
    delete from users where id=target;
  elsif act<>'data' then raise exception 'Unknown action';
  end if;
  if act<>'data' then insert into audit(by_name,action,target) values(who,act,tn); end if;
  return jsonb_build_object('now',extract(epoch from now())*1000,
    'users',(select coalesce(jsonb_agg(jsonb_build_object('id',x.id,'name',x.name,'team',x.team,'manager',x.manager,'shift',x.shift,
      'flags',(select coalesce(jsonb_agg(f.note||' ('||f.by_name||', '||f.at::date||')' order by f.at),'[]') from flags f where f.user_id=x.id),
      'breaks',(select coalesce(jsonb_agg(jsonb_build_array(extract(epoch from b.started)*1000,coalesce(extract(epoch from b.ended)*1000,0))),'[]')
        from breaks b where b.user_id=x.id and (b.ended is null or b.started>now()-interval '30 days'))) order by x.name),'[]') from users x),
    'log',(select coalesce(jsonb_agg(to_jsonb(a) order by a.id desc),'[]') from (select * from audit order by id desc limit 20) a));
end $$;
grant execute on function brb_admin(uuid,text,uuid,jsonb) to anon;
commit;

-- Make yourself admin: use your exact virtual name
update users set is_admin=true where lower(name)=lower('Ted Williams');
