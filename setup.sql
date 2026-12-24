create extension if not exists pgcrypto with schema extensions;
create table users(id uuid primary key default gen_random_uuid(), name text not null, pass_hash text not null,
  team text not null, company text not null, reports text not null, manager text not null, shift text not null);
create unique index one_name on users(lower(name));
create table breaks(id bigserial primary key, user_id uuid not null references users(id),
  started timestamptz not null default now(), ended timestamptz);
create unique index one_open_break on breaks(user_id) where ended is null;
create table sessions(token uuid primary key default gen_random_uuid(), user_id uuid not null references users(id),
  expires timestamptz not null default now()+interval '30 days');
-- Tables are closed to the public. Only the functions below can reach them.
alter table users enable row level security;
alter table breaks enable row level security;
alter table sessions enable row level security;

create function brb_uid(t uuid) returns uuid language plpgsql security definer set search_path=public as $$
declare u uuid; begin
  select user_id into u from sessions where token=t and expires>now();
  if u is null then raise exception 'Please log in again'; end if;
  return u; end $$;

create function brb_signup(p jsonb) returns uuid language plpgsql security definer set search_path=public,extensions as $$
declare u uuid; t uuid; begin
  if p->>'code' is distinct from 'brb-tracker' then raise exception 'Wrong company code'; end if;
  if length(p->>'pass')<6 or trim(p->>'name')='' then raise exception 'Name and a 6+ character password are required'; end if;
  insert into users(name,pass_hash,team,company,reports,manager,shift)
  values(trim(p->>'name'),crypt(p->>'pass',gen_salt('bf')),p->>'team',p->>'company',p->>'reports',p->>'manager',p->>'shift')
  returning id into u;
  insert into sessions(user_id) values(u) returning token into t; return t;
exception when unique_violation then raise exception 'That name is taken'; end $$;

create function brb_login(n text, pw text) returns uuid language plpgsql security definer set search_path=public,extensions as $$
declare u uuid; t uuid; begin
  select id into u from users where lower(name)=lower(trim(n)) and pass_hash=crypt(pw,pass_hash);
  if u is null then raise exception 'Name or password does not match'; end if;
  insert into sessions(user_id) values(u) returning token into t; return t; end $$;

create function brb_punch(t uuid, go_out boolean) returns void language plpgsql security definer set search_path=public as $$
declare u uuid:=brb_uid(t); begin
  if go_out then insert into breaks(user_id) values(u) on conflict do nothing;
  else update breaks set ended=now() where user_id=u and ended is null; end if; end $$;

create function brb_board(t uuid) returns jsonb language plpgsql security definer set search_path=public as $$
declare u uuid:=brb_uid(t); begin
  return jsonb_build_object('me',u,'now',extract(epoch from now())*1000,'users',(
    select jsonb_object_agg(x.id, jsonb_build_object('name',x.name,'team',x.team,'company',x.company,
      'reports',x.reports,'manager',x.manager,'shift',x.shift,'breaks',coalesce((
        select jsonb_agg(jsonb_build_array(extract(epoch from b.started)*1000,
          coalesce(extract(epoch from b.ended)*1000,0)) order by b.started)
        from breaks b where b.user_id=x.id and (b.ended is null or b.started>now()-interval '35 days')),'[]'::jsonb)))
    from users x)); end $$;

-- Let the web page call the app's functions
grant usage on schema public to anon;
grant execute on function brb_signup(jsonb), brb_login(text,text), brb_punch(uuid,boolean), brb_board(uuid) to anon;
revoke execute on function brb_uid(uuid) from public, anon, authenticated;
