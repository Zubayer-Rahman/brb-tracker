begin;
alter table users add column if not exists is_admin boolean not null default false;
alter table users add column if not exists approved boolean not null default true;
alter table users alter column approved set default false;
alter table users add column if not exists intro text not null default '';
alter table users add column if not exists title text not null default '';
alter table users add column if not exists phone text not null default '';
alter table users add column if not exists prefs jsonb not null default '{}';
create table if not exists flags(id bigserial primary key, user_id uuid not null references users(id) on delete cascade,
  note text not null, by_name text not null, at timestamptz not null default now());
create table if not exists audit(id bigserial primary key, by_name text not null, action text not null,
  target text not null, at timestamptz not null default now());
alter table flags enable row level security;
alter table audit enable row level security;

-- Remove the older functions, which showed every employee to everyone
drop function if exists brb_board(uuid);
drop function if exists brb_admin(uuid,text,uuid,jsonb);
drop function if exists brb_delete_user(uuid,uuid);

create or replace function brb_app(t uuid, act text default 'data', p jsonb default '{}')
returns jsonb language plpgsql security definer set search_path=public,extensions as $$
declare me users; x uuid:=(p->>'id')::uuid; tn text; begin
  select * into me from users where id=brb_uid(t);
  if act='profile' then
    update users set name=trim(p->>'name'), title=p->>'title', phone=p->>'phone', intro=p->>'intro',
      reports=p->>'reports', manager=p->>'manager', shift=p->>'shift' where id=me.id;
  elsif act='prefs' then update users set prefs=p where id=me.id;
  elsif act='password' then
    if me.pass_hash<>crypt(p->>'old',me.pass_hash) then raise exception 'Current password is wrong'; end if;
    if length(p->>'new')<8 then raise exception 'New password needs 8+ characters'; end if;
    update users set pass_hash=crypt(p->>'new',gen_salt('bf')) where id=me.id;
    delete from sessions where user_id=me.id and token<>t;
  elsif act<>'data' then
    if not me.is_admin then raise exception 'Admins only'; end if;
    select name into tn from users where id=x and not is_admin;
    if act<>'add' and tn is null then raise exception 'Choose an employee first'; end if;
    if act in ('add','reset') and length(coalesce(p->>'pass',''))<6 then raise exception 'Password needs 6+ characters'; end if;
    if act='add' then
      insert into users(name,pass_hash,team,company,reports,manager,shift,approved)
      values(trim(p->>'name'),crypt(p->>'pass',gen_salt('bf')),p->>'team',p->>'company',p->>'reports',p->>'manager',p->>'shift',true);
      tn:=p->>'name';
    elsif act='save' then
      update users set name=trim(p->>'name'), title=p->>'title', phone=p->>'phone', intro=p->>'intro', team=trim(p->>'team'),
        company=trim(p->>'company'), reports=p->>'reports', manager=p->>'manager', shift=p->>'shift',
        approved=(p->>'approved')::boolean where id=x;
    elsif act='reset' then update users set pass_hash=crypt(p->>'pass',gen_salt('bf')) where id=x; delete from sessions where user_id=x;
    elsif act='flag' then insert into flags(user_id,note,by_name) values(x,p->>'note',me.name);
    elsif act='unflag' then delete from flags where user_id=x;
    elsif act='end' then update breaks set ended=now() where user_id=x and ended is null;
    elsif act='break' then
      if (p->>'end')::timestamptz<=(p->>'start')::timestamptz then raise exception 'End must be after start'; end if;
      if p->>'bid'='' then insert into breaks(user_id,started,ended) values(x,(p->>'start')::timestamptz,(p->>'end')::timestamptz);
      else update breaks set started=(p->>'start')::timestamptz, ended=(p->>'end')::timestamptz where id=(p->>'bid')::bigint and user_id=x; end if;
    elsif act='unbreak' then delete from breaks where id=(p->>'bid')::bigint and user_id=x;
    elsif act='remove' then
      delete from sessions where user_id=x; delete from breaks where user_id=x; delete from users where id=x;
    else raise exception 'Unknown action';
    end if;
    insert into audit(by_name,action,target) values(me.name,act,tn);
  end if;
  select * into me from users where id=me.id;
  return jsonb_build_object('me',me.id,'admin',me.is_admin,'prefs',me.prefs,'now',extract(epoch from now())*1000,
    'users',(select coalesce(jsonb_agg(jsonb_build_object('id',u.id,'name',u.name,'title',u.title,'intro',u.intro,
        'team',u.team,'company',u.company,'reports',u.reports,'manager',u.manager,'shift',u.shift,'approved',u.approved,
        'phone',case when me.is_admin or u.id=me.id then u.phone end,
        'flags',case when me.is_admin then (select coalesce(jsonb_agg(f.note order by f.at),'[]') from flags f where f.user_id=u.id) end,
        'breaks',(select coalesce(jsonb_agg(jsonb_build_array(extract(epoch from b.started)*1000,
            coalesce(extract(epoch from b.ended)*1000,0),b.id) order by b.started),'[]')
          from breaks b where b.user_id=u.id and (b.ended is null or b.started>now()-interval '30 days'))) order by u.name),'[]')
      from users u where not u.is_admin and (me.is_admin or u.id=me.id or
        (me.approved and u.approved and lower(u.team)=lower(me.team) and lower(u.company)=lower(me.company)))),
    'log',case when me.is_admin then (select coalesce(jsonb_agg(to_jsonb(a) order by a.id desc),'[]')
      from (select * from audit order by id desc limit 30) a) end);
end $$;
grant execute on function brb_app(uuid,text,jsonb) to anon;

-- The dedicated admin account (change its password after the first login)
update users set is_admin=false where lower(name)<>'admin2026';
insert into users(name,pass_hash,team,company,reports,manager,shift,is_admin,approved)
values('Admin2026',extensions.crypt('Admin2026',extensions.gen_salt('bf')),'Admin','Admin','-','-','09:00',true,true)
on conflict ((lower(name))) do update set is_admin=true,
  pass_hash=case when users.is_admin then users.pass_hash else excluded.pass_hash end;
commit;
