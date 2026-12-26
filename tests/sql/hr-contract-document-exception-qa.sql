-- QA transactional: independent owner documents an irreversible historical
-- conflict without changing the original employment contract or time records.
begin;
do $qa$
declare
 v record;
 v_contract uuid;v_case uuid;v_evidence uuid;v_final uuid;
 v_action jsonb;v_snapshot jsonb;v_result jsonb;
 v_original date;v_old_sessions bigint;v_new_sessions bigint;
 v_locked boolean:=false;v_forged boolean:=false;v_bypass boolean:=false;v_spoof_resolved boolean:=false;
begin
 select o.organization_id,o.user_id owner_id,m.user_id admin_id,
  e.user_id person_id,e.id employee_id,
  (select min(s.work_date_local) from public.tt_work_sessions s
     where s.organization_id=e.organization_id and s.employee_id=e.id) first_work
 into v
 from public.tt_employees e
 join public.organization_memberships o
  on o.organization_id=e.organization_id and o.role='owner' and o.active
 join public.organization_memberships m
  on m.organization_id=e.organization_id and m.user_id<>o.user_id and m.active
 where e.active
 and not exists(select 1 from public.hr_employee_contracts c
   where c.organization_id=e.organization_id and c.user_id=e.user_id)
 and exists(select 1 from public.tt_work_sessions s
   where s.organization_id=e.organization_id and s.employee_id=e.id)
 limit 1;
 if not found then raise exception 'QA_NO_INDEPENDENT_OWNER_FIXTURE';end if;
 update public.organization_memberships set role='admin'
 where organization_id=v.organization_id and user_id=v.admin_id;
 insert into public.hr_employee_contracts(
   organization_id,user_id,tt_employee_id,started_on,created_by)
 values(v.organization_id,v.person_id,v.employee_id,v.first_work-15,v.admin_id)
 returning id,started_on into v_contract,v_original;
 insert into public.hr_employee_contract_versions(
  organization_id,contract_id,version_no,effective_date,change_type,job_title,created_by)
 values(v.organization_id,v_contract,1,v.first_work-15,'INITIAL','QA',v.admin_id);

 select count(*) into v_old_sessions from public.tt_work_sessions
 where organization_id=v.organization_id and employee_id=v.employee_id;

 v_result:=public.hr_correct_first_contract_start(
  v.organization_id,v_contract,v.admin_id,v.first_work+15,
  'Corregir fecha inicial pese a jornadas anteriores registradas',false);
 v_case:=(v_result->>'caseId')::uuid;
 if v_case is null then raise exception 'QA_CASE_MISSING: %',v_result;end if;
 begin
   update public.hr_contract_reconciliation_cases
     set status='RESOLVED',resolved_by=v.owner_id,resolved_at=now(),
       resolution_note='Intento fraudulento de declarar una fecha corregida'
     where organization_id=v.organization_id and id=v_case;
 exception when check_violation then
   v_spoof_resolved=sqlerrm like '%HR_RECON_RESOLVED_DATE_NOT_APPLIED%';
 end;
 if not v_spoof_resolved then raise exception 'QA_SPOOFED_RESOLVED_CASE_ACCEPTED';end if;

 v_result:=public.hr_capture_contract_reconciliation_evidence(
  v.organization_id,v_case,v.admin_id,
  'Existen jornadas anteriores a la fecha propuesta: evidencia conservada');
 v_evidence:=(v_result->>'evidenceId')::uuid;
 if v_evidence is null then raise exception 'QA_EVIDENCE_MISSING';end if;
 v_result:=public.hr_document_contract_reconciliation_exception(
  v.organization_id,v_case,v_evidence,v.owner_id,
  'Se deben documentar todas las revisiones antes del cierre por excepción');
 if v_result->>'status'<>'PENDING_ACTIONS' then
   raise exception 'QA_MISSING_REVIEWS_NOT_BLOCKED: %',v_result;end if;

 select snapshot into v_snapshot from public.hr_contract_reconciliation_evidence
 where organization_id=v.organization_id and id=v_evidence;
 for v_action in select value from jsonb_array_elements(v_snapshot->'recommendedActions')
 loop
  perform public.hr_review_contract_reconciliation_action(
   v.organization_id,v_case,v_evidence,v.admin_id,v_action->>'code',
   'VERIFIED','Se verificó y conservó el registro original para la revisión legal posterior');
 end loop;

 begin
  update public.hr_contract_reconciliation_cases
   set status='DOCUMENTED_EXCEPTION',resolved_by=v.owner_id,resolved_at=now(),
       resolution_note='Intento de cierre sin constancia inmutable de la decisión'
   where organization_id=v.organization_id and id=v_case;
 exception when check_violation then
  v_bypass=sqlerrm like '%HR_RECON_EXCEPTION_DISPOSITION_REQUIRED%';
 end;
 if not v_bypass then raise exception 'QA_DIRECT_CASE_EXCEPTION_BYPASS';end if;
 v_result:=public.hr_preview_contract_reconciliation_readiness(
  v.organization_id,v_case,v.owner_id);
 v_forged:=false;
 begin
  insert into public.hr_contract_reconciliation_final_dispositions(
   organization_id,case_id,evidence_id,original_start,proposed_start,
   disposition,decided_by,decision_note,reviewed_actions,outstanding_issues,
   evidence_sha256,disposition_sha256)
  select v.organization_id,v_case,v_evidence,v_original,v.first_work+15,
   'PRESERVE_ORIGINAL_DATE',v.owner_id,
   'Intento de almacenar una excepción con huella adulterada en QA',
   v_result->'actions',v_result->'issues',e.evidence_sha256,repeat('0',64)
  from public.hr_contract_reconciliation_evidence e where e.id=v_evidence;
 exception when check_violation then
  v_forged=sqlerrm like '%HR_RECON_FINAL_HASH_INVALID%';
 end;
 if not v_forged then raise exception 'QA_FORGED_HASH_NOT_REJECTED';end if;
 v_result:=public.hr_document_contract_reconciliation_exception(
  v.organization_id,v_case,v_evidence,v.owner_id,
  'Cierre administrativo independiente: se conserva la fecha contractual original porque la propuesta contradice jornadas registradas; requiere evaluación legal individual antes de cualquier modificación.');
 if v_result->>'status'<>'DOCUMENTED_EXCEPTION' or
    v_result->>'originalDatePreserved'<>'true' or
    v_result->>'legalCertificationProvided'<>'false' then
    raise exception 'QA_DOCUMENTED_EXCEPTION_FAILED %',v_result;end if;
 v_final:=(v_result->>'dispositionId')::uuid;
 if v_final is null then raise exception 'QA_NO_FINAL_DISPOSITION';end if;
 v_result:=public.hr_document_contract_reconciliation_exception(
  v.organization_id,v_case,v_evidence,v.owner_id,
  'Cierre administrativo independiente: se conserva la fecha contractual original porque la propuesta contradice jornadas registradas; requiere evaluación legal individual antes de cualquier modificación.');
 if v_result->>'status'<>'EXISTING' or (v_result->>'dispositionId')::uuid<>v_final then
   raise exception 'QA_REPLAY_DUPLICATED_DISPOSITION %',v_result;end if;
 if (select status from public.hr_contract_reconciliation_cases
     where organization_id=v.organization_id and id=v_case)<>'DOCUMENTED_EXCEPTION'
    or (select started_on from public.hr_employee_contracts
     where organization_id=v.organization_id and id=v_contract)<>v_original then
  raise exception 'QA_CASE_OR_CONTRACT_WRONG_STATE';end if;
 select count(*) into v_new_sessions from public.tt_work_sessions
 where organization_id=v.organization_id and employee_id=v.employee_id;
 if v_old_sessions<>v_new_sessions then
  raise exception 'QA_HISTORIC_SESSIONS_CHANGED';end if;
 begin
  update public.hr_contract_reconciliation_final_dispositions
   set decision_note='Alteración prohibida' where id=v_final;
 exception when check_violation then
   v_locked=sqlerrm like '%HR_RECON_FINAL_DISPOSITION_IMMUTABLE%';
 end;
 if not v_locked then raise exception 'QA_FINAL_DECISION_NOT_IMMUTABLE';end if;
 begin
  insert into public.hr_contract_reconciliation_final_dispositions(
   organization_id,case_id,evidence_id,original_start,proposed_start,
   disposition,decided_by,decision_note,reviewed_actions,outstanding_issues,
   evidence_sha256,disposition_sha256)
  select organization_id,case_id,evidence_id,original_start,proposed_start,
   disposition,decided_by,decision_note,reviewed_actions,outstanding_issues,
   evidence_sha256,repeat('0',64)
  from public.hr_contract_reconciliation_final_dispositions where id=v_final;
 exception when others then
   v_forged=true;
 end;
 if not v_forged then raise exception 'QA_FORGED_DISPOSITION_NOT_BLOCKED';end if;
 execute 'set constraints public.hr_recon_final_case_must_close immediate';
 raise notice 'QA_FINAL_DOCUMENTED_EXCEPTION_SEPARATION_NO_DATE_CHANGE_PASSED';
end $qa$;
rollback;