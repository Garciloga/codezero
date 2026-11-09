-- Auditable, append-only reconciliation evidence. Generates review work; it
-- deliberately does NOT change contract dates, signed documents, punch history
-- or the double-entry vacation ledger.
alter table public.hr_contract_reconciliation_cases
 add constraint hr_contract_recon_org_case_unique unique(organization_id,id);

create table public.hr_contract_reconciliation_evidence(
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null,
 case_id uuid not null,
 contract_id uuid not null,
 captured_by uuid not null references auth.users(id),
 captured_at timestamptz not null default now(),
 review_note text not null check(length(btrim(review_note)) between 10 and 500),
 snapshot jsonb not null check(jsonb_typeof(snapshot)='object'),
 evidence_sha256 text not null check(evidence_sha256 ~ '^[a-f0-9]{64}$'),
 constraint hr_recon_evidence_case_fk foreign key(organization_id,case_id)
  references public.hr_contract_reconciliation_cases(organization_id,id),
 constraint hr_recon_evidence_contract_fk foreign key(organization_id,contract_id)
  references public.hr_employee_contracts(organization_id,id),
 unique(organization_id,case_id,evidence_sha256)
);
create index hr_recon_evidence_history_idx on public.hr_contract_reconciliation_evidence
 (organization_id,case_id,captured_at desc);

alter table public.hr_contract_reconciliation_evidence enable row level security;
revoke all on public.hr_contract_reconciliation_evidence from public,anon,authenticated;
grant select,insert on public.hr_contract_reconciliation_evidence to service_role;

create or replace function codezero_private.hr_recon_evidence_append_only()
returns trigger language plpgsql security invoker set search_path='' as $$
begin
 raise exception 'HR_RECON_EVIDENCE_IMMUTABLE' using errcode='23514';
end $$;
create trigger hr_recon_evidence_immutable
 before update or delete on public.hr_contract_reconciliation_evidence
 for each row execute function codezero_private.hr_recon_evidence_append_only();
create trigger hr_recon_evidence_no_truncate
 before truncate on public.hr_contract_reconciliation_evidence
 for each statement execute function codezero_private.hr_recon_evidence_append_only();
revoke all on function codezero_private.hr_recon_evidence_append_only()
 from public,anon,authenticated;

alter table public.hr_employee_contract_activity
 drop constraint hr_employee_contract_activity_action_check;
alter table public.hr_employee_contract_activity
 add constraint hr_employee_contract_activity_action_check
 check(action in ('CREATED','PROMOTED','CONDITIONS_UPDATED','DOCUMENT_UPLOADED',
   'START_DATE_CORRECTION_REQUESTED','RECONCILIATION_APPLIED',
   'RECONCILIATION_REJECTED','RECONCILIATION_EVIDENCE_CAPTURED'));

create or replace function public.hr_capture_contract_reconciliation_evidence(
 p_org uuid,p_case uuid,p_actor uuid,p_note text
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
 v_role text;v_active boolean;
 v_case public.hr_contract_reconciliation_cases%rowtype;
 v_old_start date;
 v_impact jsonb;
 v_actions jsonb:='[]'::jsonb;
 v_snapshot jsonb;
 v_digest text;
 v_id uuid;
 v_new boolean:=false;
begin
 if p_org is null or p_case is null or p_actor is null or
    length(btrim(coalesce(p_note,''))) not between 10 and 500 then
   raise exception 'HR_RECON_EVIDENCE_ARGS_INVALID' using errcode='23514';
 end if;
 select m.role,m.active into v_role,v_active
 from public.organization_memberships m
 where m.organization_id=p_org and m.user_id=p_actor;
 if not coalesce(v_active,false) or v_role not in ('owner','admin') then
   raise exception 'HR_CONTRACT_ADMIN_REQUIRED' using errcode='42501';
 end if;
 select * into v_case
 from public.hr_contract_reconciliation_cases c
 where c.organization_id=p_org and c.id=p_case for update;
 if not found then raise exception 'HR_RECON_NOT_FOUND' using errcode='22023';end if;
 if v_case.status<>'OPEN' then
   return jsonb_build_object('status','ALREADY_CLOSED','caseId',p_case);
 end if;
 select c.started_on into v_old_start
 from public.hr_employee_contracts c
 where c.organization_id=p_org and c.id=v_case.contract_id
   and c.user_id=v_case.employee_user_id for update;
 if not found or v_old_start is distinct from v_case.old_start then
   return jsonb_build_object('status','START_DATE_CHANGED','caseId',p_case);
 end if;

 -- This function invokes the existing authorization and chronology guard in
 -- dry-run mode; no business ledger or timesheet mutation is performed.
 v_impact:=public.hr_preview_contract_correction_impact(
   p_org,v_case.contract_id,p_actor,v_case.proposed_start);

 if coalesce((v_impact#>>'{counts,contractDocuments}')::bigint,0)>0 then
   v_actions:=v_actions||jsonb_build_array(jsonb_build_object(
     'code','REVIEW_CONTRACT_DOCUMENTS','mode','MANUAL_REVIEW',
     'note','Preservar archivos firmados; comprobar condiciones y fechas originales'));
 end if;
 if coalesce((v_impact#>>'{counts,leaveLedgerEntries}')::bigint,0)>0 or
    coalesce((v_impact#>>'{counts,leaveBuckets}')::bigint,0)>0 or
    coalesce((v_impact#>>'{counts,leaveRequests}')::bigint,0)>0 then
   v_actions:=v_actions||jsonb_build_array(jsonb_build_object(
     'code','REVIEW_LEAVE_LEDGER_COMPENSATION','mode','MANUAL_REVIEW',
     'note','Determinar ajuste compensatorio del ledger inmutable sin borrar movimientos'));
 end if;
 if coalesce((v_impact#>>'{counts,workSessions}')::bigint,0)>0 or
    coalesce((v_impact#>>'{counts,timecards}')::bigint,0)>0 or
    coalesce((v_impact#>>'{counts,rawPunches}')::bigint,0)>0 then
   v_actions:=v_actions||jsonb_build_array(jsonb_build_object(
     'code','REVIEW_ATTENDANCE_ADJUSTMENTS','mode','MANUAL_REVIEW',
     'note','Verificar jornadas reales y ajustes retroactivos sin reescribir fichajes'));
 end if;
 if coalesce((v_impact#>>'{counts,supervisorApprovedPeriods}')::bigint,0)>0 or
    coalesce((v_impact#>>'{counts,employeeSignedPeriods}')::bigint,0)>0 or
    coalesce((v_impact#>>'{counts,closedPeriods}')::bigint,0)>0 then
   v_actions:=v_actions||jsonb_build_array(jsonb_build_object(
     'code','PRESERVE_APPROVALS_AND_LOCKED_PERIODS','mode','MANUAL_REVIEW',
     'note','Nunca reabrir ciclos cerrados ni invalidar firmas sin autorización'));
 end if;
 if coalesce((v_impact#>>'{counts,leavePolicyAssignments}')::bigint,0)>0 or
    coalesce((v_impact#>>'{counts,trackingPolicyAssignments}')::bigint,0)>0 then
   v_actions:=v_actions||jsonb_build_array(jsonb_build_object(
     'code','VERIFY_POLICY_TIMELINES','mode','MANUAL_REVIEW',
     'note','Comprobar asignaciones efectivas, aniversarios y prorrateos'));
 end if;
 if jsonb_array_length(v_actions)=0 then
   v_actions:=jsonb_build_array(jsonb_build_object(
     'code','RETRY_SAFE_CORRECTION','mode','SAFE_REVALIDATION',
     'note','Volver a validar en la transacción de aplicación'));
 end if;

 v_snapshot:=jsonb_build_object('caseId',p_case,'contractId',v_case.contract_id,
   'employeeId',v_case.employee_user_id,'oldStart',v_case.old_start,
   'proposedStart',v_case.proposed_start,'impact',v_impact,
   'recommendedActions',v_actions,'historyRewriteAllowed',false);
 v_digest:=encode(sha256(convert_to(v_snapshot::text,'UTF8')),'hex');
 insert into public.hr_contract_reconciliation_evidence(
   organization_id,case_id,contract_id,captured_by,review_note,snapshot,evidence_sha256
 ) values(p_org,p_case,v_case.contract_id,p_actor,btrim(p_note),v_snapshot,v_digest)
 on conflict(organization_id,case_id,evidence_sha256) do nothing
 returning id into v_id;
 if v_id is not null then v_new:=true;end if;
 if v_id is null then
   select id into v_id from public.hr_contract_reconciliation_evidence e
   where e.organization_id=p_org and e.case_id=p_case and e.evidence_sha256=v_digest;
 end if;
 if v_id is null then raise exception 'HR_RECON_EVIDENCE_NOT_SAVED' using errcode='23514';end if;
 if v_new then
   insert into public.hr_employee_contract_activity(
     organization_id,contract_id,actor_id,action,detail)
   values(p_org,v_case.contract_id,p_actor,'RECONCILIATION_EVIDENCE_CAPTURED',
     jsonb_build_object('caseId',p_case,'evidenceId',v_id,'sha256',v_digest,
       'note',btrim(p_note),'actionCount',jsonb_array_length(v_actions)));
 end if;
 return jsonb_build_object('status',case when v_new then 'CAPTURED' else 'EXISTING' end,
   'caseId',p_case,'evidenceId',v_id,'sha256',v_digest,
   'recommendedActions',v_actions,'impactStatus',v_impact->>'status');
end $$;
revoke all on function public.hr_capture_contract_reconciliation_evidence(uuid,uuid,uuid,text)
 from public,anon,authenticated;
grant execute on function public.hr_capture_contract_reconciliation_evidence(uuid,uuid,uuid,text)
 to service_role;
