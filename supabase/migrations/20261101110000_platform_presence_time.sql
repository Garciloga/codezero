-- Garciloga · connected presence + bounded, first-party usage time.
-- Counters begin when this migration and the client are enabled; no historical backfill.
begin;
create table if not exists public.platform_presence_state (
 user_id uuid primary key references public.profiles(id) on delete cascade,
 session_id uuid not null,
 last_seen_at timestamptz not null default now(),
 last_active_at timestamptz,
 connected boolean not null default false,
 active boolean not null default false,
 check(not active or connected)
);
alter table public.platform_presence_state enable row level security;
alter table public.platform_presence_state force row level security;
revoke all on public.platform_presence_state from public,anon,authenticated;
grant all on public.platform_presence_state to service_role;

create table if not exists public.platform_presence_daily (
 user_id uuid not null references public.profiles(id) on delete cascade,
 day date not null,
 connected_seconds integer not null default 0 check(connected_seconds between 0 and 86400),
 active_seconds integer not null default 0 check(active_seconds between 0 and 86400),
 first_seen_at timestamptz not null default now(),
 last_seen_at timestamptz not null default now(),
 primary key(user_id,day),
 check(active_seconds <= connected_seconds)
);
create index if not exists platform_presence_daily_day_idx on public.platform_presence_daily(day,user_id);
alter table public.platform_presence_daily enable row level security;
alter table public.platform_presence_daily force row level security;
revoke all on public.platform_presence_daily from public,anon,authenticated;
grant all on public.platform_presence_daily to service_role;

-- The RPC accepts only the authenticated identity supplied by the server route.
-- A single user row serializes simultaneous tabs to avoid multiplying time.
create or replace function public.record_platform_presence(
 p_user uuid,p_session uuid,p_connected boolean,p_active boolean
) returns boolean language plpgsql security invoker set search_path='' as $$
declare
 observed timestamptz := clock_timestamp();
 previous public.platform_presence_state%rowtype;
 elapsed integer := 0;
 connected_add integer := 0;
 active_add integer := 0;
begin
 if p_user is null or p_session is null or p_connected is null or p_active is null
    or (p_active and not p_connected) then raise exception 'INVALID_PRESENCE'; end if;
 if not exists(
   select 1 from public.profiles
   where id=p_user and status='active' and deleted_at is null
 ) then return false; end if;
 insert into public.platform_presence_state(user_id,session_id,last_seen_at,last_active_at,connected,active)
 values(p_user,p_session,observed,case when p_active then observed else null end,p_connected,p_active)
 on conflict(user_id) do nothing;
 select * into previous from public.platform_presence_state where user_id=p_user for update;
 if not found then return false;end if;
 -- A hidden/closing tab cannot take another currently connected tab offline.
 if not p_connected and previous.session_id<>p_session then return true;end if;
 elapsed := greatest(0,floor(extract(epoch from observed-previous.last_seen_at))::integer);
 -- Network gaps and abandoned tabs must not add unobserved hours.
 if previous.connected and elapsed between 1 and 65 then
    connected_add:=elapsed;
    if previous.active then active_add:=elapsed;end if;
 end if;
 if connected_add>0 then
   insert into public.platform_presence_daily(user_id,day,connected_seconds,active_seconds,first_seen_at,last_seen_at)
   values(p_user,(observed at time zone 'America/Mexico_City')::date,connected_add,active_add,previous.last_seen_at,observed)
   on conflict(user_id,day) do update
    set connected_seconds=least(86400,public.platform_presence_daily.connected_seconds+excluded.connected_seconds),
        active_seconds=least(86400,public.platform_presence_daily.active_seconds+excluded.active_seconds),
        last_seen_at=excluded.last_seen_at;
 end if;
 update public.platform_presence_state
 set session_id=p_session,last_seen_at=observed,connected=p_connected,active=p_active,
     last_active_at=case when p_active then observed else last_active_at end
 where user_id=p_user;
 return true;
end $$;
revoke all on function public.record_platform_presence(uuid,uuid,boolean,boolean) from public,anon,authenticated;
grant execute on function public.record_platform_presence(uuid,uuid,boolean,boolean) to service_role;

-- Personal scope returns only self. Company scope is restricted to its active
-- owner/admin and active memberships, never the platform-wide owner by default.
create or replace function public.platform_presence_report(
 p_actor uuid,p_org uuid default null,p_days integer default 30
) returns table(
 user_id uuid,full_name text,email text,
 connected_seconds bigint,active_seconds bigint,
 last_seen_at timestamptz,online boolean,active_now boolean
) language plpgsql security invoker set search_path='' as $$
begin
 if p_days not in (7,30,90) or p_days is null then raise exception 'INVALID_PERIOD';end if;
 if p_actor is null or not exists(
    select 1 from public.profiles p where p.id=p_actor
    and p.status='active' and p.deleted_at is null
 ) then raise exception 'FORBIDDEN';end if;
 if p_org is not null and not exists(
    select 1 from public.organization_memberships m
    join public.organizations o on o.id=m.organization_id and o.active
    where m.organization_id=p_org and m.user_id=p_actor and m.active
    and m.role in ('owner','admin')
 ) then raise exception 'FORBIDDEN';end if;
 return query
 with persons as (
   select p.id,p.full_name::text,p.email::text
   from public.profiles p
   where p.status='active' and p.deleted_at is null
   and (
     (p_org is null and p.id=p_actor) or
     (p_org is not null and exists(
       select 1 from public.organization_memberships m
       where m.organization_id=p_org and m.user_id=p.id and m.active
     ))
   )
 ), totals as (
   select d.user_id,sum(d.connected_seconds)::bigint connected_seconds,
     sum(d.active_seconds)::bigint active_seconds
   from public.platform_presence_daily d
   join persons p on p.id=d.user_id
   where d.day>=(now() at time zone 'America/Mexico_City')::date-(p_days-1)
   group by d.user_id
 )
 select p.id,p.full_name,p.email,coalesce(t.connected_seconds,0)::bigint,
     coalesce(t.active_seconds,0)::bigint,
     s.last_seen_at,
     coalesce(s.connected and s.last_seen_at>now()-interval '75 seconds',false),
     coalesce(s.connected and s.active and s.last_seen_at>now()-interval '75 seconds',false)
 from persons p
 left join totals t on t.user_id=p.id
 left join public.platform_presence_state s on s.user_id=p.id
 order by p.full_name nulls last,p.email,p.id;
end $$;
revoke all on function public.platform_presence_report(uuid,uuid,integer) from public,anon,authenticated;
grant execute on function public.platform_presence_report(uuid,uuid,integer) to service_role;

-- Limited retention for personal activity history. Current status is kept while
-- the user exists, but becomes offline automatically after heartbeat expiry.
select cron.schedule('garciloga-platform-presence-retention','18 3 * * *',
 $$delete from public.platform_presence_daily where day<(now() at time zone 'America/Mexico_City')::date-400;$$);
commit;
