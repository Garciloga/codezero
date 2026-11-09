-- 2026-11-09: Fecha contractual canónica para devengos MX y protección preingreso.
-- Conserva el ledger y el catch-up de 30 días existente; NO activa cron.
-- QA hardening: only active HR admins can post grants; catch up to 30 days without duplicating statutory credits.
create or replace function public.leave_accrue_mx_anniversaries(
 p_tenant uuid,p_actor uuid,p_limit integer default 100,p_after_assignment uuid default null
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
 r record; years_worked integer; grant_days numeric(8,4);
 anniversary date; local_today date; cycle text; idempotency uuid;
 hash text; existing_bucket uuid; created_bucket uuid;
 scanned integer:=0; granted integer:=0; last_assignment uuid; actor_role text; actor_active boolean;
begin
 if p_tenant is null or p_actor is null or p_limit<1 or p_limit>500
 then raise exception 'LEAVE_ACCRUAL_INVALID_ARGUMENTS' using errcode='23514';end if;
 select role,active into actor_role,actor_active from public.organization_memberships
 where organization_id=p_tenant and user_id=p_actor;
 if not coalesce(actor_active,false) or actor_role not in ('admin','owner')
 then raise exception 'LEAVE_ACCRUAL_ADMIN_REQUIRED' using errcode='42501';end if;
 for r in
  select a.id as assignment_id,a.employee_id,a.policy_id,coalesce((select min(c.started_on) from public.hr_employee_contracts c
    where c.organization_id=a.tenant_id
      and (c.user_id=e.user_id or c.tt_employee_id=e.id)
      and c.contract_status<>'DRAFT'),e.hired_on),
    coalesce(e.timezone,b.timezone,o.default_timezone,'UTC') as zone,
    p.policy_config#>>'{unit_settings,tracking_unit}' as tracking_unit,
    p.policy_config#>>'{unit_settings,standard_hours_per_day}' as standard_hours
  from public.employee_time_off_policy_assignments a
  join public.tt_employees e on e.id=a.employee_id and e.organization_id=a.tenant_id
  join public.time_off_policies p on p.id=a.policy_id and p.tenant_id=a.tenant_id
  left join public.tt_branches b on b.id=e.branch_id and b.organization_id=e.organization_id
  left join public.tt_organization_settings o on o.organization_id=e.organization_id
  where a.tenant_id=p_tenant and e.active and p.is_active and coalesce((select min(c.started_on) from public.hr_employee_contracts c
    where c.organization_id=a.tenant_id
      and (c.user_id=e.user_id or c.tt_employee_id=e.id)
      and c.contract_status<>'DRAFT'),e.hired_on) is not null
    and p.category='VACATION_STATUTORY' and p.jurisdiction_code='MX_LFT'
    and p.policy_config#>>'{accrual_and_tenure,frequency}'='ANNUAL_ANNIVERSARY'
    and (p_after_assignment is null or a.id>p_after_assignment)
  order by a.id limit p_limit
 loop
  scanned:=scanned+1;
  last_assignment:=r.assignment_id;
  local_today:=(now() at time zone r.zone)::date;
  years_worked:=extract(year from age(local_today,r.hired_on))::integer;
  if years_worked<1 then continue;end if;
  anniversary:=(r.hired_on + make_interval(years=>years_worked))::date;
  -- A manual run may catch up to 30 days after the anniversary, but never
  -- backfill older cycles without a separate verified import process.
  if anniversary>local_today or anniversary<local_today-30 then continue;end if;
  -- An anniversary outside all documented employment intervals must never grant leave.
  if exists (
    select 1 from public.hr_employee_contracts c
    join public.tt_employees e on e.id=r.employee_id and e.organization_id=p_tenant
    where c.organization_id=p_tenant and (c.user_id=e.user_id or c.tt_employee_id=e.id)
      and c.contract_status<>'DRAFT'
  ) and not exists (
    select 1 from public.hr_employee_contracts c
    join public.tt_employees e on e.id=r.employee_id and e.organization_id=p_tenant
    where c.organization_id=p_tenant and (c.user_id=e.user_id or c.tt_employee_id=e.id)
      and c.contract_status<>'DRAFT' and c.started_on<=anniversary
      and (c.ended_on is null or c.ended_on>=anniversary)
  ) then continue;end if;
  if not exists(
   select 1 from public.employee_time_off_policy_assignments a
    where a.id=r.assignment_id and a.effective_from<=anniversary
      and (a.effective_to is null or a.effective_to>=anniversary)
  ) then continue;end if;
  if years_worked<=5 then grant_days:=10+2*years_worked;
  else grant_days:=22+2*floor((years_worked-6)::numeric/5);end if;
  if r.tracking_unit='HOURS' then
    grant_days:=grant_days*coalesce(r.standard_hours::numeric,8);
  elsif r.tracking_unit is distinct from 'DAYS' then
    raise exception 'LEAVE_MX_UNSUPPORTED_UNIT' using errcode='23514';
  end if;
  cycle:='MX-ANV-'||to_char(anniversary,'YYYY-MM-DD')||'-Y'||years_worked::text;
  select id into existing_bucket from public.employee_accrual_buckets
    where tenant_id=p_tenant and employee_id=r.employee_id and policy_id=r.policy_id
      and cycle_label=cycle and effective_from=anniversary;
  if existing_bucket is not null then continue;end if;
  hash:=md5('mx-leave-grant:'||p_tenant::text||r.employee_id::text||
    r.policy_id::text||cycle);
  idempotency:=(substr(hash,1,8)||'-'||substr(hash,9,4)||'-'||
    substr(hash,13,4)||'-'||substr(hash,17,4)||'-'||substr(hash,21,12))::uuid;
  created_bucket:=public.leave_grant_bucket(
    p_tenant,r.employee_id,r.policy_id,p_actor,idempotency,
    cycle,grant_days,anniversary,null,'ACCRUAL_GRANT');
  if created_bucket is not null then granted:=granted+1;end if;
 end loop;
 return jsonb_build_object('scanned',scanned,'granted',granted,
   'nextCursor',case when scanned=p_limit then last_assignment else null end);
end $$;

-- Guard at the database boundary: no new earned/reserved bucket can begin before the
-- first employment date. Existing ledger entries are retained, never mass-updated.
create or replace function codezero_private.hr_guard_leave_bucket_start()
returns trigger language plpgsql security invoker set search_path='' as $$
declare first_hire date;
begin
  select coalesce((
    select min(c.started_on) from public.hr_employee_contracts c
    where c.organization_id=new.tenant_id
      and (c.user_id=e.user_id or c.tt_employee_id=e.id)
      and c.contract_status<>'DRAFT'
  ),e.hired_on) into first_hire
  from public.tt_employees e
  where e.organization_id=new.tenant_id and e.id=new.employee_id;

  if first_hire is not null and new.effective_from<first_hire then
    raise exception 'LEAVE_BUCKET_BEFORE_CONTRACT_START' using errcode='23514';
  end if;
  return new;
end $$;
drop trigger if exists hr_leave_bucket_start_guard on public.employee_accrual_buckets;
create trigger hr_leave_bucket_start_guard before insert or update of effective_from,employee_id,tenant_id
  on public.employee_accrual_buckets for each row
  execute function codezero_private.hr_guard_leave_bucket_start();
revoke all on function codezero_private.hr_guard_leave_bucket_start() from public,anon,authenticated;
