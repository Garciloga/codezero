-- Final reconciliation readiness: a read-only checklist, NOT a legal
-- certification and NOT a way to override immutable evidence.
create or replace function public.hr_preview_contract_reconciliation_readiness(
 p_org uuid,p_case uuid,p_actor uuid
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
 v_case public.hr_contract_reconciliation_cases%rowtype;
 v_evidence public.hr_contract_reconciliation_evidence%rowtype;
 v_role text;v_active boolean;
 v_current date;
 v_action jsonb;
 v_code text;
 v_decision text;
 v_kind text;
 v_total bigint;
 v_posted bigint;
 v_issues jsonb:='[]'::jsonb;
 v_checked jsonb:='[]'::jsonb;
 v_signed_docs bigint:=0;
 v_work_days bigint:=0;
 v_owner_name text;
 v_preview jsonb;
begin
 if p_org is null or p_case is null or p_actor is null then
  raise exception 'HR_RECON_READINESS_INVALID_ARGS' using errcode='23514';
 end if;
 select m.role,m.active into v_role,v_active
 from public.organization_memberships m
 where m.organization_id=p_org and m.user_id=p_actor;
 if not coalesce(v_active,false) or v_role not in ('owner','admin') then
  raise exception 'HR_CONTRACT_ADMIN_REQUIRED' using errcode='42501';
 end if;
 select * into v_case from public.hr_contract_reconciliation_cases c
 where c.organization_id=p_org and c.id=p_case;
 if not found then raise exception 'HR_RECON_NOT_FOUND' using errcode='22023';end if;
 if v_case.status<>'OPEN' then
  return jsonb_build_object('status','ALREADY_CLOSED','caseId',p_case);
 end if;
 select c.started_on into v_current from public.hr_employee_contracts c
 where c.organization_id=p_org and c.id=v_case.contract_id
   and c.user_id=v_case.employee_user_id;
 if not found or v_current is distinct from v_case.old_start then
  return jsonb_build_object('status','START_DATE_CHANGED','caseId',p_case);
 end if;
 select * into v_evidence from public.hr_contract_reconciliation_evidence e
 where e.organization_id=p_org and e.case_id=p_case
 order by e.captured_at desc,e.id desc limit 1;
 if not found then
   return jsonb_build_object('status','DIAGNOSIS_MISSING','caseId',p_case,
    'issues',jsonb_build_array(jsonb_build_object('code','CAPTURE_DIAGNOSIS')));
 end if;

 for v_action in select value from jsonb_array_elements(
  coalesce(v_evidence.snapshot->'recommendedActions','[]'::jsonb)) loop
   v_code:=v_action->>'code';
   select r.decision into v_decision
   from public.hr_contract_reconciliation_action_reviews r
   where r.organization_id=p_org and r.case_id=p_case
     and r.evidence_id=v_evidence.id and r.action_code=v_code
   order by r.reviewed_at desc,r.id desc limit 1;
   if v_decision is null then
     v_issues:=v_issues||jsonb_build_array(jsonb_build_object(
       'code','REVIEW_PENDING','actionCode',v_code));
     v_checked:=v_checked||jsonb_build_array(jsonb_build_object(
       'actionCode',v_code,'status','PENDING_REVIEW'));
     continue;
   end if;
   if v_decision='ADJUSTMENT_REQUIRED' and
    v_code in ('REVIEW_LEAVE_LEDGER_COMPENSATION','REVIEW_ATTENDANCE_ADJUSTMENTS') then
      v_kind:=case when v_code='REVIEW_LEAVE_LEDGER_COMPENSATION' then
        'LEAVE_BALANCE' else 'ATTENDANCE_MINUTES' end;
      select count(*) into v_total from public.hr_contract_compensation_proposals p
      where p.organization_id=p_org and p.case_id=p_case
        and p.evidence_id=v_evidence.id and p.kind=v_kind;
      if v_kind='LEAVE_BALANCE' then
        select count(*) into v_posted from public.hr_contract_compensation_proposals p
        join public.hr_contract_compensation_authorizations a
          on a.organization_id=p.organization_id and a.proposal_id=p.id
           and a.decision='APPROVE'
        join public.hr_contract_leave_compensation_applications x
          on x.organization_id=p.organization_id and x.proposal_id=p.id
           and x.authorization_id=a.id
        where p.organization_id=p_org and p.case_id=p_case
          and p.evidence_id=v_evidence.id and p.kind=v_kind;
      else
        select count(*) into v_posted from public.hr_contract_compensation_proposals p
        join public.hr_contract_compensation_authorizations a
          on a.organization_id=p.organization_id and a.proposal_id=p.id
           and a.decision='APPROVE'
        join public.hr_contract_attendance_compensation_applications x
          on x.organization_id=p.organization_id and x.proposal_id=p.id
           and x.authorization_id=a.id
        where p.organization_id=p_org and p.case_id=p_case
          and p.evidence_id=v_evidence.id and p.kind=v_kind;
      end if;
      if v_total=0 or v_posted<>v_total then
        v_issues:=v_issues||jsonb_build_array(jsonb_build_object(
          'code','UNPOSTED_PROPOSALS','actionCode',v_code,
          'proposalCount',v_total,'postedCount',v_posted));
        v_checked:=v_checked||jsonb_build_array(jsonb_build_object(
          'actionCode',v_code,'status','PENDING_APPLICATION',
          'proposalCount',v_total,'postedCount',v_posted));
      else
        v_checked:=v_checked||jsonb_build_array(jsonb_build_object(
          'actionCode',v_code,'status','REVIEWED_AND_POSTED',
          'proposalCount',v_total));
      end if;
   else
     v_checked:=v_checked||jsonb_build_array(jsonb_build_object(
       'actionCode',v_code,'status','REVIEWED','decision',v_decision));
   end if;
 end loop;

 select count(*) into v_signed_docs from public.hr_employee_contract_documents d
 where d.organization_id=p_org and d.contract_id=v_case.contract_id;
 if v_signed_docs>0 then
  v_issues:=v_issues||jsonb_build_array(jsonb_build_object(
    'code','CONTRACT_DOCUMENTS_REQUIRE_LEGAL_REVIEW','count',v_signed_docs));
 end if;
 if v_case.proposed_start>v_case.old_start then
   select count(distinct s.work_date_local) into v_work_days
   from public.tt_work_sessions s
   join public.tt_employees e on e.organization_id=s.organization_id
       and e.id=s.employee_id and e.user_id=v_case.employee_user_id
   where s.organization_id=p_org
     and s.work_date_local>=v_case.old_start
     and s.work_date_local<v_case.proposed_start;
   if v_work_days>0 then
     v_issues:=v_issues||jsonb_build_array(jsonb_build_object(
       'code','RECORDED_WORK_BEFORE_NEW_HIRE_DATE','days',v_work_days));
   end if;
 end if;
 v_preview:=public.hr_correct_first_contract_start(
  p_org,v_case.contract_id,p_actor,v_case.proposed_start,
  'Verificación previa de cierre contractual',true);
 if v_preview->>'status'<>'SAFE' then
  v_issues:=v_issues||jsonb_build_array(jsonb_build_object(
    'code','SAFE_DATE_CHANGE_BLOCKED','blockers',v_preview->'blockers'));
 end if;
 return jsonb_build_object(
   'status',case when jsonb_array_length(v_issues)=0 then
     'READY_FOR_SAFE_RETRY' else 'REVIEW_REQUIRED' end,
   'caseId',p_case,'evidenceId',v_evidence.id,
   'originalStart',v_case.old_start,'proposedStart',v_case.proposed_start,
   'actions',v_checked,'issues',v_issues,
   'signedDocumentCount',v_signed_docs,
   'workDaysBeforeNewStart',v_work_days,
   'autoFinalizationAllowed',false,'historyRewriteAllowed',false,
   'legalCertificationProvided',false
 );
end $$;
revoke all on function public.hr_preview_contract_reconciliation_readiness(uuid,uuid,uuid)
 from public,anon,authenticated;
grant execute on function public.hr_preview_contract_reconciliation_readiness(uuid,uuid,uuid)
 to service_role;
