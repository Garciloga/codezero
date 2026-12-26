-- Safe reconciliation path: legacy case with NO protected history may be
-- retried and must reconcile contract, initial version and case atomically.
-- Test data and all writes are rolled back.
begin;
do $qa$
declare
 v record;
 v_contract_id uuid;
 case_id uuid;
 result jsonb;
 faked boolean:=false;
 n integer;
begin
 select m.organization_id,m.user_id from public.organization_memberships m
 where m.active and m.role in ('owner','admin')
   and not exists(select 1 from public.tt_employees e
      where e.organization_id=m.organization_id and e.user_id=m.user_id)
   and not exists(select 1 from public.hr_employee_contracts c
      where c.organization_id=m.organization_id and c.user_id=m.user_id)
 limit 1 into v;
 if not found then raise exception 'QA_NO_SAFE_MEMBER_FIXTURE';end if;

 insert into public.hr_employee_contracts(
   organization_id,user_id,started_on,created_by)
 values(v.organization_id,v.user_id,current_date-90,v.user_id)
 returning id into v_contract_id;
 insert into public.hr_employee_contract_versions(
   organization_id,contract_id,version_no,effective_date,change_type,job_title,created_by)
 values(v.organization_id,v_contract_id,1,current_date-90,'INITIAL','QA Safe',v.user_id);
 insert into public.hr_contract_reconciliation_cases(
   organization_id,contract_id,employee_user_id,old_start,proposed_start,
   reason,requested_by,blockers)
 values(v.organization_id,v_contract_id,v.user_id,current_date-90,current_date-60,
   'QA: revisar corrección inocua de ingreso de contrato inicial',
   v.user_id,'{}'::jsonb)
 returning id into case_id;

 begin
   update public.hr_contract_reconciliation_cases
   set status='RESOLVED',resolved_by=v.user_id,resolved_at=now(),
       resolution_note='Intento de resolver el caso sin cambiar fecha real'
   where organization_id=v.organization_id and id=case_id;
 exception when check_violation then
   faked=sqlerrm like '%HR_RECON_RESOLVED_DATE_NOT_APPLIED%';
 end;
 if not faked then raise exception 'QA_DIRECT_SAFE_CASE_SPOOFED';end if;

 result:=public.hr_process_contract_reconciliation_case(
   v.organization_id,case_id,v.user_id,'RETRY_SAFE',
   'Se verificó ausencia de movimientos protegidos y se aprobó la fecha propuesta');
 if result->>'status'<>'RESOLVED' then
   raise exception 'QA_SAFE_RETRY_WAS_NOT_APPLIED %',result;end if;
 if (select started_on from public.hr_employee_contracts c
       where c.organization_id=v.organization_id and c.id=v_contract_id)
     <>current_date-60 then
   raise exception 'QA_SAFE_CONTRACT_DATE_NOT_UPDATED';end if;
 if (select effective_date from public.hr_employee_contract_versions x
       where x.organization_id=v.organization_id and x.contract_id=v_contract_id
       and x.version_no=1)<>current_date-60 then
   raise exception 'QA_SAFE_VERSION_NOT_UPDATED';end if;
 if (select status from public.hr_contract_reconciliation_cases c
      where c.organization_id=v.organization_id and c.id=case_id)<>'RESOLVED' then
   raise exception 'QA_SAFE_CASE_NOT_RESOLVED';end if;
 result:=public.hr_process_contract_reconciliation_case(
   v.organization_id,case_id,v.user_id,'RETRY_SAFE',
   'Reintento idéntico no debe reescribir una fecha ya corregida');
 if result->>'status'<>'ALREADY_CLOSED' then
   raise exception 'QA_SAFE_RETRY_NOT_IDEMPOTENT %',result;end if;
 select count(*) into n from public.hr_employee_contract_activity a
 where a.organization_id=v.organization_id and a.contract_id=v_contract_id
   and a.action='RECONCILIATION_APPLIED';
 if n<>1 then raise exception 'QA_SAFE_AUDIT_NOT_ONCE %',n;end if;
 -- An unrelated correction request can still be explicitly rejected,
 -- without altering the verified hire date or prior case.
 insert into public.hr_contract_reconciliation_cases(
   organization_id,contract_id,employee_user_id,old_start,proposed_start,
   reason,requested_by,blockers)
 values(v.organization_id,v_contract_id,v.user_id,current_date-60,current_date-45,
   'QA: solicitud adicional de corrección que no debe aplicarse',
   v.user_id,'{}'::jsonb)
 returning id into case_id;
 result:=public.hr_process_contract_reconciliation_case(
   v.organization_id,case_id,v.user_id,'REJECT',
   'No procede una segunda corrección sobre el contrato verificado');
 if result->>'status'<>'REJECTED' then
   raise exception 'QA_LEGITIMATE_REJECTION_FAILED %',result;
 end if;
 if (select started_on from public.hr_employee_contracts c
       where c.id=v_contract_id)<>current_date-60 then
   raise exception 'QA_REJECT_ALTERED_CONTRACT';
 end if;
 if (select count(*) from public.hr_contract_reconciliation_cases x
       where x.organization_id=v.organization_id and x.contract_id=v_contract_id
       and x.status='REJECTED')<>1 then
   raise exception 'QA_REJECT_NOT_AUDITED';
 end if;
 select count(*) into n from public.hr_contract_reconciliation_cases x
 where x.organization_id=v.organization_id and x.contract_id=v_contract_id
   and x.employee_user_id=v.user_id
   and x.status in ('OPEN','RESOLVED','REJECTED','DOCUMENTED_EXCEPTION');
 if n<>2 then
   raise exception 'QA_DOSSIER_HISTORY_MUST_INCLUDE_BOTH_CLOSED_OUTCOMES: %',n;
 end if;
 raise notice 'QA_SAFE_RECONCILIATION_REAL_DATE_CHANGE_AND_IDEMPOTENCY_PASS';
end $qa$;
rollback;