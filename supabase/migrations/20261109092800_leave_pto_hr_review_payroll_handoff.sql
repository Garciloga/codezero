-- Reviewed presence evidence is not a payroll payment authorization.
-- Store immutable HR decisions and nonmonetary payroll handoff drafts only.
create table public.leave_reconciliation_hr_decisions(
 id uuid primary key default uuid_generate_v4(),
 tenant_id uuid not null,
 reconciliation_id uuid not null,
 actor_id uuid not null,
 decision text not null check(decision in ('VALIDATE_EVIDENCE','RETURN_FOR_CORRECTION')),
 reason text not null check(length(btrim(reason)) between 6 and 2000),
 idempotency_key uuid not null,
 created_at timestamptz not null default now(),
 unique(tenant_id,reconciliation_id),
 unique(tenant_id,idempotency_key),
 unique(tenant_id,id),
 foreign key(tenant_id,actor_id) references public.organization_memberships(organization_id,user_id)
);
alter table public.leave_shift_reconciliation_runs
 add constraint leave_shift_reconciliation_runs_tenant_id_id_uq unique(tenant_id,id);
alter table public.leave_reconciliation_hr_decisions
 add constraint leave_hr_decisions_receipt_fk foreign key(tenant_id,reconciliation_id)
 references public.leave_shift_reconciliation_runs(tenant_id,id);
create index leave_hr_decision_actor_idx on public.leave_reconciliation_hr_decisions(tenant_id,actor_id,created_at);
alter table public.leave_reconciliation_hr_decisions enable row level security;
revoke all on public.leave_reconciliation_hr_decisions from public,anon,authenticated,service_role;
grant select on public.leave_reconciliation_hr_decisions to service_role;
create trigger leave_hr_decision_immutable before update or delete on public.leave_reconciliation_hr_decisions
 for each row execute function codezero_private.leave_immutable();
create trigger leave_hr_decision_no_truncate before truncate on public.leave_reconciliation_hr_decisions
 for each statement execute function codezero_private.leave_immutable();

-- Prepared attendance evidence is NOT a payroll posting.
-- Deliberately excludes currency, wages, payable hours, and deductions.
create table public.leave_payroll_handoff_drafts(
 id uuid primary key default uuid_generate_v4(),
 tenant_id uuid not null,
 hr_decision_id uuid not null,
 reconciliation_id uuid not null,
 employee_id uuid not null,
 shift_id uuid not null,
 evidence_hash text not null check(evidence_hash ~ '^[a-f0-9]{32}$'),
 scheduled_minutes integer not null check(scheduled_minutes>0),
 approved_leave_minutes integer not null check(approved_leave_minutes>=0),
 presence_minutes integer not null check(presence_minutes>=0),
 review_status text not null default 'AWAITING_PAYROLL_REVIEW'
  check(review_status='AWAITING_PAYROLL_REVIEW'),
 created_at timestamptz not null default now(),
 unique(tenant_id,hr_decision_id),
 unique(tenant_id,reconciliation_id),
 foreign key(tenant_id,hr_decision_id) references public.leave_reconciliation_hr_decisions(tenant_id,id),
 foreign key(tenant_id,reconciliation_id) references public.leave_shift_reconciliation_runs(tenant_id,id),
 foreign key(tenant_id,employee_id) references public.tt_employees(organization_id,id),
 foreign key(tenant_id,shift_id) references public.tt_shifts_scheduled(organization_id,id)
);
create index leave_payroll_handoff_employee_idx on public.leave_payroll_handoff_drafts(tenant_id,employee_id,created_at desc);
create index leave_payroll_handoff_shift_idx on public.leave_payroll_handoff_drafts(tenant_id,shift_id);
alter table public.leave_payroll_handoff_drafts enable row level security;
revoke all on public.leave_payroll_handoff_drafts from public,anon,authenticated,service_role;
grant select on public.leave_payroll_handoff_drafts to service_role;
create trigger leave_payroll_handoff_immutable before update or delete on public.leave_payroll_handoff_drafts
 for each row execute function codezero_private.leave_immutable();
create trigger leave_payroll_handoff_no_truncate before truncate on public.leave_payroll_handoff_drafts
 for each statement execute function codezero_private.leave_immutable();

-- Reproduce the exact source JSON used by leave_capture_shift_reconciliation.
-- Any changed shift, session or leave status invalidates the receipt.
create function codezero_private.leave_current_reconciliation_source(p_tenant uuid,p_shift uuid)
returns jsonb language sql stable set search_path='' as $$
 select jsonb_build_object('version','leave-presence-reconcile-v1','shift_id',s.id,
  'shift_start',s.start_utc,'shift_end',s.end_utc,
  'expected_break_minutes',s.expected_break_minutes,
  'sessions',(select coalesce(jsonb_agg(jsonb_build_object(
    'id',w.id,'in',w.clock_in_utc,'out',w.clock_out_utc,'state',w.state)
    order by w.id),'[]'::jsonb)
    from public.tt_work_sessions w
    where w.organization_id=p_tenant and w.scheduled_shift_id=s.id and w.employee_id=s.employee_id),
  'leave',(select coalesce(jsonb_agg(jsonb_build_object(
    'id',i.id,'request_id',i.request_id,'start',i.start_utc,'end',i.end_utc,'status',r.status)
    order by i.id),'[]'::jsonb)
    from public.leave_request_intervals i
    join public.leave_requests r on r.id=i.request_id and r.tenant_id=i.tenant_id
    where i.tenant_id=p_tenant and i.shift_id=s.id and i.employee_id=s.employee_id))
 from public.tt_shifts_scheduled s where s.organization_id=p_tenant and s.id=p_shift
$$;
revoke all on function codezero_private.leave_current_reconciliation_source(uuid,uuid)
 from public,anon,authenticated,service_role;

create function public.leave_review_reconciliation(
 p_tenant uuid,p_reconciliation uuid,p_actor uuid,p_decision text,p_reason text,p_idempotency uuid
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
 run_row public.leave_shift_reconciliation_runs%rowtype;
 shift_row public.tt_shifts_scheduled%rowtype;
 actor_role text; actor_active boolean; subject_user uuid;
 existing public.leave_reconciliation_hr_decisions%rowtype;
 latest_id uuid; decision_id uuid; handoff_id uuid;
 latest_source jsonb;
begin
 if p_tenant is null or p_reconciliation is null or p_actor is null or p_idempotency is null
  or p_decision not in ('VALIDATE_EVIDENCE','RETURN_FOR_CORRECTION')
  or char_length(btrim(coalesce(p_reason,''))) not between 6 and 2000
 then raise exception 'LEAVE_REVIEW_INVALID_ARGUMENTS' using errcode='23514';end if;
 select m.role,m.active into actor_role,actor_active
 from public.organization_memberships m
 where m.organization_id=p_tenant and m.user_id=p_actor;
 if not coalesce(actor_active,false) or actor_role not in ('admin','owner')
 then raise exception 'LEAVE_REVIEW_HR_ADMIN_REQUIRED' using errcode='42501';end if;
 select * into run_row from public.leave_shift_reconciliation_runs
 where tenant_id=p_tenant and id=p_reconciliation;
 if not found then raise exception 'LEAVE_REVIEW_RECEIPT_NOT_FOUND' using errcode='23514';end if;
 select * into shift_row from public.tt_shifts_scheduled
 where organization_id=p_tenant and id=run_row.shift_id for update;
 if not found then raise exception 'LEAVE_REVIEW_SHIFT_NOT_FOUND' using errcode='23514';end if;
 select user_id into subject_user from public.tt_employees
 where organization_id=p_tenant and id=run_row.employee_id;
 if subject_user=p_actor then raise exception 'LEAVE_REVIEW_SELF_APPROVAL_FORBIDDEN' using errcode='42501';end if;
 select * into existing from public.leave_reconciliation_hr_decisions
 where tenant_id=p_tenant and idempotency_key=p_idempotency;
 if found then
  if existing.reconciliation_id is distinct from p_reconciliation or existing.actor_id is distinct from p_actor
   or existing.decision is distinct from p_decision or existing.reason is distinct from p_reason
  then raise exception 'LEAVE_REVIEW_IDEMPOTENCY_REUSED' using errcode='23514';end if;
  return jsonb_build_object('decisionId',existing.id,'decision',existing.decision,'replayed',true);
 end if;
 if exists(select 1 from public.leave_reconciliation_hr_decisions
  where tenant_id=p_tenant and reconciliation_id=p_reconciliation)
 then raise exception 'LEAVE_REVIEW_ALREADY_DECIDED' using errcode='23514';end if;
 select id into latest_id from public.leave_shift_reconciliation_runs
 where tenant_id=p_tenant and shift_id=run_row.shift_id
 order by created_at desc,id desc limit 1;
 if latest_id is distinct from p_reconciliation
 then raise exception 'LEAVE_REVIEW_STALE_RECEIPT' using errcode='23514';end if;
 latest_source:=codezero_private.leave_current_reconciliation_source(p_tenant,run_row.shift_id);
 if latest_source is distinct from run_row.evidence->'source'
 then raise exception 'LEAVE_REVIEW_SOURCE_CHANGED' using errcode='23514';end if;
 if p_decision='VALIDATE_EVIDENCE' and
    (run_row.state<>'COVERED' or run_row.has_overlap or
     run_row.has_leave_work_collision or run_row.unresolved_breaks or run_row.uncovered_minutes<>0
     or run_row.approved_leave_minutes<=0)
 then raise exception 'LEAVE_REVIEW_REQUIRES_CORRECTION' using errcode='23514';end if;
 if p_decision='VALIDATE_EVIDENCE' and exists(
  select 1 from public.tt_work_sessions w
  join public.tt_payroll_periods period on period.id=w.period_id and period.organization_id=w.organization_id
  where w.organization_id=p_tenant and w.employee_id=run_row.employee_id
   and w.scheduled_shift_id=run_row.shift_id and period.status in ('LOCKED','EXPORTED'))
 then raise exception 'LEAVE_REVIEW_PAYROLL_PERIOD_LOCKED' using errcode='23514';end if;
 insert into public.leave_reconciliation_hr_decisions(
 tenant_id,reconciliation_id,actor_id,decision,reason,idempotency_key)
 values(p_tenant,p_reconciliation,p_actor,p_decision,p_reason,p_idempotency)
 returning id into decision_id;
 if p_decision='VALIDATE_EVIDENCE' then
  insert into public.leave_payroll_handoff_drafts(
    tenant_id,hr_decision_id,reconciliation_id,employee_id,shift_id,evidence_hash,
    scheduled_minutes,approved_leave_minutes,presence_minutes)
  values(p_tenant,decision_id,p_reconciliation,run_row.employee_id,run_row.shift_id,
    run_row.source_hash,run_row.scheduled_minutes,run_row.approved_leave_minutes,run_row.presence_minutes)
  returning id into handoff_id;
 end if;
 return jsonb_build_object('decisionId',decision_id,'decision',p_decision,
   'handoffDraftId',handoff_id,'replayed',false);
end $$;
revoke all on function public.leave_review_reconciliation(uuid,uuid,uuid,text,text,uuid)
 from public,anon,authenticated;
grant execute on function public.leave_review_reconciliation(uuid,uuid,uuid,text,text,uuid)
 to service_role;
