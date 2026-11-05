-- Free 5-user organization: basic time & attendance, intentionally isolated from
-- premium tt_* / payroll / geolocation / biometrics / automatic legal compliance.
-- After a paid upgrade, records remain for authorized READ-ONLY historical access.
create table if not exists public.free_work_sessions (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null references public.free_organizations(id),
 user_id uuid not null references auth.users(id),
 clock_in_at timestamptz not null default clock_timestamp(),
 clock_out_at timestamptz,
 break_started_at timestamptz,
 break_seconds integer not null default 0 check (break_seconds >= 0),
 work_note text check (work_note is null or length(work_note)<=300),
 created_at timestamptz not null default now(),
 check (clock_out_at is null or clock_out_at >= clock_in_at),
 check (clock_out_at is null or break_started_at is null)
);
create unique index if not exists free_work_one_open_per_member
 on public.free_work_sessions(organization_id,user_id) where clock_out_at is null;
create index if not exists free_work_org_recent_idx
 on public.free_work_sessions(organization_id,clock_in_at desc);
create index if not exists free_work_user_recent_idx
 on public.free_work_sessions(user_id,clock_in_at desc);

create table if not exists public.free_time_command_results (
 organization_id uuid not null references public.free_organizations(id),
 user_id uuid not null references auth.users(id),
 request_id uuid not null,
 action text not null,
 result jsonb not null,
 created_at timestamptz not null default now(),
 primary key (organization_id,user_id,request_id)
);
create index if not exists free_time_cmd_created_idx
 on public.free_time_command_results(created_at);

create table if not exists public.free_time_off_requests (
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null references public.free_organizations(id),
 user_id uuid not null references auth.users(id),
 category text not null check (category in ('vacation','personal','other')),
 starts_on date not null,
 ends_on date not null,
 note text check (note is null or length(note)<=300),
 status text not null default 'pending' check (status in ('pending','approved','rejected')),
 requested_at timestamptz not null default now(),
 decided_at timestamptz,
 decided_by uuid references auth.users(id),
 check (ends_on>=starts_on and ends_on-starts_on <= 30),
 check ((status='pending' and decided_at is null and decided_by is null)
   or (status<>'pending' and decided_at is not null and decided_by is not null))
);
create index if not exists free_time_off_recent_idx
 on public.free_time_off_requests(organization_id,requested_at desc);
create index if not exists free_time_off_member_idx
 on public.free_time_off_requests(user_id,requested_at desc);
create unique index if not exists free_time_off_duplicate_pending_idx
 on public.free_time_off_requests(organization_id,user_id,starts_on,ends_on,category)
 where status='pending';

alter table public.free_work_sessions enable row level security;
alter table public.free_time_command_results enable row level security;
alter table public.free_time_off_requests enable row level security;
revoke all on table public.free_work_sessions,public.free_time_command_results,
 public.free_time_off_requests from public,anon,authenticated;
grant select,insert,update,delete on table public.free_work_sessions,
 public.free_time_command_results,public.free_time_off_requests to service_role;

-- Preserve accurate history when a member is removed or the Free tenant upgrades.
-- Never leave a permanently open shift after it loses write access.
create or replace function public.free_time_close_departed_member()
returns trigger language plpgsql set search_path to '' as $$
declare stamp timestamptz:=clock_timestamp();
begin
 update public.free_work_sessions s
  set clock_out_at=stamp,
      break_seconds=s.break_seconds+case when s.break_started_at is null then 0
        else greatest(0,floor(extract(epoch from(stamp-s.break_started_at)))::integer) end,
      break_started_at=null
 where s.organization_id=old.organization_id and s.user_id=old.user_id and s.clock_out_at is null;
 return old;
end $$;
drop trigger if exists free_time_member_removal_close on public.free_organization_memberships;
create trigger free_time_member_removal_close
 before delete on public.free_organization_memberships
 for each row execute function public.free_time_close_departed_member();

create or replace function public.free_time_close_archived_org()
returns trigger language plpgsql set search_path to '' as $$
declare stamp timestamptz:=clock_timestamp();
begin
 if old.active and not new.active then
  update public.free_work_sessions s
   set clock_out_at=stamp,
       break_seconds=s.break_seconds+case when s.break_started_at is null then 0
         else greatest(0,floor(extract(epoch from(stamp-s.break_started_at)))::integer) end,
       break_started_at=null
   where s.organization_id=new.id and s.clock_out_at is null;
 end if;
 return new;
end $$;
drop trigger if exists free_time_org_archive_close on public.free_organizations;
create trigger free_time_org_archive_close
 before update of active on public.free_organizations
 for each row execute function public.free_time_close_archived_org();
revoke all on function public.free_time_close_departed_member(),public.free_time_close_archived_org()
 from public,anon,authenticated;

create or replace function public.free_time_clock(
 p_actor uuid,p_org uuid,p_action text,p_request uuid,p_note text default null
) returns jsonb language plpgsql set search_path to '' as $$
declare v public.free_work_sessions%rowtype; prior public.free_time_command_results%rowtype;
        stamp timestamptz:=clock_timestamp(); result jsonb; latest_break integer;
begin
 if p_request is null or p_action not in ('clock_in','break_start','break_end','clock_out')
   then raise exception 'INVALID_ACTION';end if;
 -- Serialize every attendance write for this tenant. In addition, keep one
 -- open session per member via the partial unique index.
 perform 1 from public.free_organizations where id=p_org and active for update;
 if not found then raise exception 'FREE_ORG_INACTIVE';end if;
 perform 1 from public.free_organization_memberships
  where organization_id=p_org and user_id=p_actor;
 if not found then raise exception 'FORBIDDEN';end if;
 select * into prior from public.free_time_command_results
  where organization_id=p_org and user_id=p_actor and request_id=p_request;
 if prior.request_id is not null then
  if prior.action<>p_action then raise exception 'REQUEST_REUSED';end if;
  return prior.result;
 end if;
 select * into v from public.free_work_sessions
  where organization_id=p_org and user_id=p_actor and clock_out_at is null
  order by clock_in_at desc limit 1 for update;
 if p_action='clock_in' then
  if v.id is not null then raise exception 'ALREADY_CLOCKED_IN';end if;
  insert into public.free_work_sessions(organization_id,user_id,clock_in_at)
   values(p_org,p_actor,stamp) returning * into v;
 elsif p_action='clock_out' then
  if v.id is null then raise exception 'NOT_CLOCKED_IN';end if;
  if p_note is not null and length(p_note)>300 then raise exception 'NOTE_TOO_LONG';end if;
  latest_break:=greatest(0,floor(extract(epoch from (stamp-coalesce(v.break_started_at,stamp))))::int);
  update public.free_work_sessions
   set clock_out_at=stamp,break_seconds=v.break_seconds+case when v.break_started_at is null then 0 else latest_break end,
       break_started_at=null,work_note=nullif(btrim(p_note),'')
   where id=v.id returning * into v;
 elsif p_action='break_start' then
  if v.id is null then raise exception 'NOT_CLOCKED_IN';end if;
  if v.break_started_at is not null then raise exception 'BREAK_ALREADY_STARTED';end if;
  update public.free_work_sessions set break_started_at=stamp where id=v.id returning * into v;
 else
  if v.id is null then raise exception 'NOT_CLOCKED_IN';end if;
  if v.break_started_at is null then raise exception 'BREAK_NOT_STARTED';end if;
  latest_break:=greatest(0,floor(extract(epoch from(stamp-v.break_started_at)))::int);
  update public.free_work_sessions set break_seconds=v.break_seconds+latest_break,
    break_started_at=null where id=v.id returning * into v;
 end if;
 result:=jsonb_build_object('session_id',v.id,'action',p_action,
  'clock_in_at',v.clock_in_at,'clock_out_at',v.clock_out_at,
  'break_started_at',v.break_started_at,'break_seconds',v.break_seconds);
 insert into public.free_time_command_results(organization_id,user_id,request_id,action,result)
  values(p_org,p_actor,p_request,p_action,result);
 insert into public.free_organization_audit(organization_id,actor_id,action)
  values(p_org,p_actor,'free_'||p_action);
 return result;
end $$;

create or replace function public.free_time_off_create(
 p_actor uuid,p_org uuid,p_category text,p_start date,p_end date,p_note text default null
) returns uuid language plpgsql set search_path to '' as $$
declare v_request_id uuid;
begin
 perform 1 from public.free_organizations where id=p_org and active for update;
 if not found then raise exception 'FREE_ORG_INACTIVE';end if;
 perform 1 from public.free_organization_memberships where organization_id=p_org and user_id=p_actor;
 if not found then raise exception 'FORBIDDEN';end if;
 if p_category not in ('vacation','personal','other') or p_start is null or p_end is null
  or p_end<p_start or p_end-p_start>30 or p_start<current_date-30 or p_start>current_date+365
  or (p_note is not null and length(p_note)>300) then raise exception 'INVALID_TIME_OFF';end if;
 if exists(select 1 from public.free_time_off_requests
   where organization_id=p_org and user_id=p_actor and status in ('pending','approved')
    and starts_on<=p_end and ends_on>=p_start) then raise exception 'TIME_OFF_OVERLAP';end if;
 insert into public.free_time_off_requests(organization_id,user_id,category,starts_on,ends_on,note)
  values(p_org,p_actor,p_category,p_start,p_end,nullif(btrim(p_note),'')) returning free_time_off_requests.id into v_request_id;
 insert into public.free_organization_audit(organization_id,actor_id,action)
  values(p_org,p_actor,'free_time_off_requested');
 return v_request_id;
end $$;

create or replace function public.free_time_off_decide(
 p_actor uuid,p_org uuid,p_request uuid,p_decision text
) returns void language plpgsql set search_path to '' as $$
begin
 perform 1 from public.free_organizations where id=p_org and owner_id=p_actor and active for update;
 if not found then raise exception 'FORBIDDEN';end if;
 if p_decision not in ('approved','rejected') then raise exception 'INVALID_DECISION';end if;
 update public.free_time_off_requests set status=p_decision,decided_by=p_actor,decided_at=now()
  where id=p_request and organization_id=p_org and status='pending';
 if not found then raise exception 'REQUEST_UNAVAILABLE';end if;
 insert into public.free_organization_audit(organization_id,actor_id,action)
  values(p_org,p_actor,'free_time_off_'||p_decision);
end $$;

revoke all on function public.free_time_clock(uuid,uuid,text,uuid,text),
 public.free_time_off_create(uuid,uuid,text,date,date,text),
 public.free_time_off_decide(uuid,uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.free_time_clock(uuid,uuid,text,uuid,text),
 public.free_time_off_create(uuid,uuid,text,date,date,text),
 public.free_time_off_decide(uuid,uuid,uuid,text) to service_role;
