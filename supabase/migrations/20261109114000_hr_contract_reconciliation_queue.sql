-- Reconciliation work queue for date corrections with irreversible evidence.
-- No retroactive ledger/timecard rewrite. Only explicit reconciliation requests.
create table public.hr_contract_reconciliation_cases(
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  contract_id uuid not null,
  employee_user_id uuid not null,
  old_start date not null,
  proposed_start date not null,
  reason text not null check(length(btrim(reason)) between 10 and 500),
  blockers jsonb not null default '{}'::jsonb,
  status text not null default 'OPEN' check(status in ('OPEN','RESOLVED','REJECTED')),
  requested_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  resolved_by uuid references auth.users(id),
  resolved_at timestamptz,
  resolution_note text,
  constraint hr_recon_contract_fk foreign key(organization_id,contract_id)
    references public.hr_employee_contracts(organization_id,id),
  constraint hr_recon_resolution_check check(
    (status='OPEN' and resolved_by is null and resolved_at is null)
    or (status<>'OPEN' and resolved_by is not null and resolved_at is not null
      and length(btrim(coalesce(resolution_note,'')))>=10)
  )
);
create index hr_contract_recon_company_idx on public.hr_contract_reconciliation_cases
  (organization_id,status,created_at desc);
create unique index hr_contract_recon_open_unique on public.hr_contract_reconciliation_cases
  (organization_id,contract_id,proposed_start) where status='OPEN';
alter table public.hr_contract_reconciliation_cases enable row level security;
revoke all on public.hr_contract_reconciliation_cases from public,anon,authenticated;
grant select,insert,update on public.hr_contract_reconciliation_cases to service_role;

-- Changes of a closed request cannot erase its evidence or rewrite its reason.
create or replace function codezero_private.hr_recon_protect_history()
returns trigger language plpgsql security invoker set search_path='' as $$
begin
 if tg_op='DELETE' then
   raise exception 'HR_RECON_DELETE_FORBIDDEN' using errcode='23514';
 end if;
 if old.status<>'OPEN' or
    (new.organization_id,new.contract_id,new.employee_user_id,new.old_start,
     new.proposed_start,new.reason,new.blockers,new.requested_by,new.created_at)
    is distinct from
    (old.organization_id,old.contract_id,old.employee_user_id,old.old_start,
     old.proposed_start,old.reason,old.blockers,old.requested_by,old.created_at)
    or new.status='OPEN' or new.status not in ('RESOLVED','REJECTED')
 then
   raise exception 'HR_RECON_IMMUTABLE_HISTORY' using errcode='23514';
 end if;
 return new;
end $$;
create trigger hr_contract_recon_immutable
before update or delete on public.hr_contract_reconciliation_cases
for each row execute function codezero_private.hr_recon_protect_history();
revoke all on function codezero_private.hr_recon_protect_history() from public,anon,authenticated;

-- Recreate existing secured correction RPC with queue insert only in the REVIEW_REQUIRED path.
create or replace function public.hr_correct_first_contract_start(
  p_org uuid,p_contract uuid,p_actor uuid,p_new_start date,p_reason text,p_dry_run boolean default true
) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  contract_row record;
  acting_role text;acting_active boolean;
  old_start date;
  employee_id uuid;legacy_hire date;
  has_ledger boolean:=false;
  has_leave_requests boolean:=false;
  has_work_sessions boolean:=false;
  has_timecards boolean:=false;
  has_punches boolean:=false;
  has_shifts boolean:=false;
  has_documents boolean:=false;
  has_timeline_conflicts boolean:=false;
  has_hire_mismatch boolean:=false;
  blocking jsonb;
  review_required boolean;
  assignments_rebased integer:=0;tracking_rebased integer:=0;
  reconciliation_id uuid;
begin
  if p_org is null or p_contract is null or p_actor is null or p_new_start is null
     or length(btrim(coalesce(p_reason,'')))<10 or length(p_reason)>500
  then raise exception 'HR_CONTRACT_DATE_INVALID' using errcode='23514';end if;

  select role,active into acting_role,acting_active
  from public.organization_memberships
  where organization_id=p_org and user_id=p_actor;
  if not coalesce(acting_active,false) or acting_role not in ('owner','admin')
  then raise exception 'HR_CONTRACT_ADMIN_REQUIRED' using errcode='42501';end if;

  perform pg_advisory_xact_lock(hashtextextended('hr-first-start:'||p_org::text||p_contract::text,0));
  select c.* into contract_row from public.hr_employee_contracts c
  where c.id=p_contract and c.organization_id=p_org for update;
  if not found then raise exception 'HR_CONTRACT_NOT_FOUND' using errcode='22023';end if;
  old_start:=contract_row.started_on;
  if p_new_start=old_start then
    return jsonb_build_object('status','UNCHANGED','startDate',old_start);
  end if;
  if contract_row.ended_on is not null and p_new_start>contract_row.ended_on then
    raise exception 'HR_CONTRACT_AFTER_TERMINATION' using errcode='23514';end if;
  if exists(
    select 1 from public.hr_employee_contracts c
    where c.organization_id=p_org and c.user_id=contract_row.user_id
      and c.id<>p_contract and c.started_on<old_start
  ) then raise exception 'HR_ONLY_FIRST_CONTRACT_CAN_REDATE' using errcode='23514';end if;
  if exists(
    select 1 from public.hr_employee_contracts c
    where c.organization_id=p_org and c.user_id=contract_row.user_id and c.id<>p_contract
      and c.started_on<=coalesce(contract_row.ended_on,'infinity'::date)
      and coalesce(c.ended_on,'infinity'::date)>=p_new_start
  ) then raise exception 'HR_CONTRACT_OVERLAP' using errcode='23514';end if;
  if not exists(
    select 1 from public.hr_employee_contract_versions v
    where v.organization_id=p_org and v.contract_id=p_contract and v.version_no=1
      and v.change_type='INITIAL'
  ) then raise exception 'HR_INITIAL_CONTRACT_VERSION_REQUIRED' using errcode='23514';end if;

  select e.id,e.hired_on into employee_id,legacy_hire
  from public.tt_employees e
  where e.organization_id=p_org and e.user_id=contract_row.user_id
  for update;

  has_hire_mismatch:=(employee_id is not null and legacy_hire is not null and legacy_hire<>old_start);
  if employee_id is not null then
    select exists(select 1 from public.employee_accrual_buckets b where b.tenant_id=p_org and b.employee_id=employee_id),
           exists(select 1 from public.leave_requests r where r.tenant_id=p_org and r.employee_id=employee_id),
           exists(select 1 from public.tt_work_sessions w where w.organization_id=p_org and w.employee_id=employee_id),
           exists(select 1 from public.tt_calculated_timecards t where t.organization_id=p_org and t.employee_id=employee_id),
           exists(select 1 from public.tt_time_punches_raw p where p.organization_id=p_org and p.employee_id=employee_id),
           exists(select 1 from public.tt_shifts_scheduled sh where sh.organization_id=p_org and sh.employee_id=employee_id)
      into has_ledger,has_leave_requests,has_work_sessions,has_timecards,has_punches,has_shifts;
    has_timeline_conflicts:=exists(
      select 1 from public.employee_time_off_policy_assignments a
      where a.tenant_id=p_org and a.employee_id=employee_id
        and (a.effective_from<p_new_start and a.effective_from<>old_start
          or a.effective_from=old_start and a.effective_to is not null and a.effective_to<p_new_start)
    ) or exists(
      select 1 from public.tt_policy_assignments a
      where a.organization_id=p_org and a.employee_id=employee_id and a.level='EMPLOYEE'
        and (a.effective_from<p_new_start and a.effective_from<>old_start
          or a.effective_from=old_start and a.effective_to is not null and a.effective_to<p_new_start)
    );
  end if;
  has_documents:=exists(
    select 1 from public.hr_employee_contract_documents d
    where d.organization_id=p_org and d.contract_id=p_contract
  );
  has_timeline_conflicts:=has_timeline_conflicts or exists(
    select 1 from public.hr_employee_contract_versions v
    where v.organization_id=p_org and v.contract_id=p_contract
      and v.version_no>1 and v.effective_date<=p_new_start
  );

  blocking:=jsonb_build_object(
    'leaveLedger',has_ledger,'leaveRequests',has_leave_requests,
    'workSessions',has_work_sessions,'timecards',has_timecards,
    'punches',has_punches,'scheduledShifts',has_shifts,
    'contractDocuments',has_documents,'policyTimeline',has_timeline_conflicts,
    'legacyHireMismatch',has_hire_mismatch
  );
  review_required:=has_ledger or has_leave_requests or has_work_sessions or has_timecards
    or has_punches or has_shifts or has_documents or has_timeline_conflicts or has_hire_mismatch;
  if p_dry_run then
    return jsonb_build_object('status',case when review_required then 'REVIEW_REQUIRED' else 'SAFE' end,
      'oldStart',old_start,'newStart',p_new_start,'blockers',blocking);
  end if;
  if review_required then
    -- A blocked request creates an auditable administrative work item; no
    -- timesheets or immutable leave entries are modified.
    insert into public.hr_contract_reconciliation_cases(
      organization_id,contract_id,employee_user_id,old_start,proposed_start,
      reason,blockers,requested_by
    ) values(p_org,p_contract,contract_row.user_id,old_start,p_new_start,
      btrim(p_reason),blocking,p_actor)
    on conflict(organization_id,contract_id,proposed_start)
      where status='OPEN' do nothing
    returning id into reconciliation_id;
    if reconciliation_id is null then
      select id into reconciliation_id
      from public.hr_contract_reconciliation_cases
      where organization_id=p_org and contract_id=p_contract and proposed_start=p_new_start
        and status='OPEN' order by created_at desc limit 1;
    end if;
    insert into public.hr_employee_contract_activity(organization_id,contract_id,actor_id,action,detail)
    values(p_org,p_contract,p_actor,'START_DATE_CORRECTION_REQUESTED',
      jsonb_build_object('oldStart',old_start,'newStart',p_new_start,'status','REVIEW_REQUIRED',
        'caseId',reconciliation_id,'reason',btrim(p_reason),'blockers',blocking));
    return jsonb_build_object('status','REVIEW_REQUIRED','oldStart',old_start,
      'newStart',p_new_start,'caseId',reconciliation_id,'blockers',blocking);
  end if;

  -- Se actualizan de forma atómica solo políticas sin fichajes ni movimientos;
  -- cada cambio queda registrado en el historial contractual inmutable.
  update public.hr_employee_contracts set started_on=p_new_start
    where organization_id=p_org and id=p_contract;
  update public.hr_employee_contract_versions set effective_date=p_new_start
    where organization_id=p_org and contract_id=p_contract and version_no=1;

  if employee_id is not null then
    update public.tt_employees set hired_on=p_new_start
      where organization_id=p_org and id=employee_id;
    update public.employee_time_off_policy_assignments
      set effective_from=p_new_start
      where tenant_id=p_org and employee_id=employee_id and effective_from=old_start;
    get diagnostics assignments_rebased=row_count;
    update public.tt_policy_assignments
      set effective_from=p_new_start
      where organization_id=p_org and employee_id=employee_id
        and level='EMPLOYEE' and effective_from=old_start;
    get diagnostics tracking_rebased=row_count;
  end if;

  insert into public.hr_employee_contract_activity(organization_id,contract_id,actor_id,action,detail)
  values(p_org,p_contract,p_actor,'START_DATE_CORRECTION_REQUESTED',
    jsonb_build_object('oldStart',old_start,'newStart',p_new_start,'status','APPLIED',
      'reason',btrim(p_reason),'leaveAssignmentsRebased',assignments_rebased,
      'trackingAssignmentsRebased',tracking_rebased));

  return jsonb_build_object('status','APPLIED','oldStart',old_start,'newStart',p_new_start,
    'leaveAssignmentsRebased',assignments_rebased,'trackingAssignmentsRebased',tracking_rebased);
end $$;

revoke all on function public.hr_correct_first_contract_start(uuid,uuid,uuid,date,text,boolean)
from public,anon,authenticated;
grant execute on function public.hr_correct_first_contract_start(uuid,uuid,uuid,date,text,boolean)
to service_role;
