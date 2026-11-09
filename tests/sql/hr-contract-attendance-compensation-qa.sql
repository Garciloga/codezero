-- QA only. Exercise the real attendance compensation flow in one
-- transaction; ROLLBACK guarantees no employee or accounting fixture persists.
begin;
do $qa$
declare v record;c uuid;recon uuid;ev uuid;proposal uuid;bad_proposal uuid;
 source_period uuid;target_period uuid;ss uuid;card uuid;
 answer jsonb;posted jsonb;replayed jsonb;readiness jsonb;
 retro_count integer;app_count integer;guarded boolean:=false;rejection_guarded boolean:=false;
begin
 select o.organization_id,o.user_id owner_id,m.user_id admin_id,
 e.id employee_id,e.user_id target_user,
 (select min(s.work_date_local) from public.tt_work_sessions s
  where s.organization_id=e.organization_id and s.employee_id=e.id) work_day
 into v
 from public.tt_employees e
 join public.organization_memberships o on o.organization_id=e.organization_id
   and o.role='owner' and o.active
 join public.organization_memberships m on m.organization_id=e.organization_id
   and m.user_id<>o.user_id and m.active
 where e.active and not exists(select 1 from public.hr_employee_contracts h
  where h.organization_id=e.organization_id and h.user_id=e.user_id)
 and exists(select 1 from public.tt_work_sessions s
  where s.organization_id=e.organization_id and s.employee_id=e.id)
 limit 1;
 if not found then raise exception 'QA_NO_EMPLOYEE_FIXTURE';end if;
 update public.organization_memberships set role='admin'
  where organization_id=v.organization_id and user_id=v.admin_id;
 insert into public.hr_employee_contracts(organization_id,user_id,tt_employee_id,started_on,created_by)
 values(v.organization_id,v.target_user,v.employee_id,v.work_day-15,v.admin_id)
 returning id into c;
 insert into public.hr_employee_contract_versions(organization_id,contract_id,version_no,effective_date,change_type,job_title,created_by)
 values(v.organization_id,c,1,v.work_day-15,'INITIAL','QA',v.admin_id);
 insert into public.tt_payroll_periods(organization_id,starts_on,ends_on,status)
 values(v.organization_id,v.work_day-5,v.work_day+1,'OPEN') returning id into source_period;
 insert into public.tt_payroll_periods(organization_id,starts_on,ends_on,status)
 values(v.organization_id,current_date-1,current_date+6,'OPEN') returning id into target_period;
 insert into public.tt_work_sessions(organization_id,employee_id,period_id,work_date_local)
 values(v.organization_id,v.employee_id,source_period,v.work_day) returning id into ss;
 insert into public.tt_calculated_timecards(
 organization_id,employee_id,work_session_id,period_id,work_date_local,
 day_type,worked_minutes,regular_minutes,overtime_minutes,currency,policy_snapshot,engine_version)
 values(v.organization_id,v.employee_id,ss,source_period,v.work_day,
 'DAY',480,480,0,'MXN','{}'::jsonb,'qa.1') returning id into card;
 insert into public.tt_timecard_pay_buckets(organization_id,timecard_id,bucket,minutes,multiplier)
 values(v.organization_id,card,'REGULAR',480,1);
 update public.tt_payroll_periods set status='LOCKED',locked_at=now() where id=source_period;

 answer:=public.hr_correct_first_contract_start(v.organization_id,c,v.admin_id,
 v.work_day+15,'Cambiar ingreso con asistencia ya cerrada y auditada',false);
 recon:=(answer->>'caseId')::uuid;
 if recon is null then raise exception 'QA_CASE_MISSING %',answer;end if;
 answer:=public.hr_capture_contract_reconciliation_evidence(v.organization_id,recon,v.admin_id,
 'La tarjeta de horas regulares necesita un ajuste retroactivo documentado');
 ev:=(answer->>'evidenceId')::uuid;
 perform public.hr_review_contract_reconciliation_action(v.organization_id,recon,ev,v.admin_id,
 'REVIEW_ATTENDANCE_ADJUSTMENTS','ADJUSTMENT_REQUIRED',
 'La tarjeta original necesita compensación de minutos en periodo posterior');
 answer:=public.hr_propose_contract_compensation(v.organization_id,recon,ev,v.admin_id,
 'ATTENDANCE_MINUTES',null,v.work_day,null,-600,
 'Prueba de descuento superior a los minutos originalmente registrados');
 bad_proposal:=(answer->>'proposalId')::uuid;
 perform public.hr_authorize_contract_compensation(v.organization_id,bad_proposal,
 v.owner_id,'APPROVE','Aprobación independiente para validar control de saldo insuficiente');
 answer:=public.hr_apply_contract_attendance_compensation(v.organization_id,bad_proposal,
 v.owner_id,target_period,'REGULAR');
 if answer->>'status'<>'INSUFFICIENT_CATEGORY_MINUTES' or answer->>'posted'<>'false' then
   raise exception 'QA_NEGATIVE_MINUTES_NOT_BLOCKED %',answer;end if;
 answer:=public.hr_propose_contract_compensation(v.organization_id,recon,ev,v.admin_id,
 'ATTENDANCE_MINUTES',null,v.work_day,null,-30,
 'Treinta minutos de diferencia respaldados por la tarjeta original');
 proposal:=(answer->>'proposalId')::uuid;
 if answer->>'status'<>'PROPOSED' then raise exception 'QA_PROPOSAL_MISSING %',answer;end if;
 answer:=public.hr_authorize_contract_compensation(v.organization_id,proposal,
  v.owner_id,'APPROVE','El propietario independiente confirma horas regulares y destino');
 if answer->>'status'<>'AUTHORIZED_FOR_SEPARATE_POSTING' then
  raise exception 'QA_AUTH_MISSING %',answer;end if;
 begin
  update public.hr_contract_reconciliation_cases
     set status='REJECTED',resolved_by=v.owner_id,resolved_at=now(),
       resolution_note='Intento de rechazo directo pese a aprobación independiente'
     where organization_id=v.organization_id and id=recon;
 exception when check_violation then
    rejection_guarded=sqlerrm like '%HR_RECON_APPROVED_COMPENSATION_REQUIRES_DISPOSITION%';
 end;
 if not rejection_guarded then
  raise exception 'QA_APPROVED_COMPENSATION_DIRECT_REJECTION_ACCEPTED';
 end if;

 answer:=public.hr_apply_contract_attendance_compensation(v.organization_id,proposal,
 v.owner_id,target_period,'OVERTIME_150');
 if answer->>'status'<>'CATEGORY_NOT_IN_ORIGINAL_CARD' then
  raise exception 'QA_UNGROUNDED_BUCKET_ACCEPTED %',answer;end if;
 posted:=public.hr_apply_contract_attendance_compensation(v.organization_id,proposal,
 v.owner_id,target_period,'REGULAR');
 if posted->>'status'<>'POSTED' or posted->>'payrollUnaffected'<>'true' then
  raise exception 'QA_POSTING_FAILED %',posted;end if;
 replayed:=public.hr_apply_contract_attendance_compensation(v.organization_id,proposal,
 v.owner_id,target_period,'REGULAR');
 if replayed->>'status'<>'ALREADY_APPLIED' or
  replayed->>'retroactiveAdjustmentId'<>posted->>'retroactiveAdjustmentId' then
  raise exception 'QA_IDEMPOTENCY_FAILED %',replayed;end if;
 select count(*) into retro_count from public.tt_retroactive_adjustments r
 where r.organization_id=v.organization_id and r.employee_id=v.employee_id
 and r.id=(posted->>'retroactiveAdjustmentId')::uuid and r.delta_minutes=-30
 and r.delta_amount_cents is null and r.original_period_id=source_period
 and r.target_period_id=target_period and r.bucket='REGULAR';
 select count(*) into app_count from public.hr_contract_attendance_compensation_applications a
 where a.organization_id=v.organization_id and a.case_id=recon;
 if retro_count<>1 or app_count<>1 then
  raise exception 'QA_APPLICATION_COUNT_INVALID %, %',retro_count,app_count;end if;
 begin
  update public.tt_retroactive_adjustments set delta_minutes=-15
   where id=(posted->>'retroactiveAdjustmentId')::uuid;
 exception when check_violation then
  guarded=sqlerrm like '%HR_TT_COMP_RETROACTIVE_IMMUTABLE%';end;
 if not guarded then raise exception 'QA_APPLIED_RETRO_WAS_MUTABLE';end if;
 if (select status from public.tt_payroll_periods where id=source_period)<>'LOCKED' or
  (select minutes from public.tt_timecard_pay_buckets where timecard_id=card and bucket='REGULAR')<>480
 then raise exception 'QA_ORIGINAL_ATTENDANCE_REWRITTEN';end if;
 readiness:=public.hr_preview_contract_reconciliation_readiness(
  v.organization_id,recon,v.owner_id);
 if readiness->>'status'<>'REVIEW_REQUIRED' or
    readiness->>'autoFinalizationAllowed'<>'false' or
    not exists(select 1 from jsonb_array_elements(readiness->'issues') x
      where x->>'code'='UNPOSTED_PROPOSALS') then
   raise exception 'QA_CLOSURE_READINESS_DID_NOT_BLOCK_UNPOSTED_PROPOSALS %',readiness;
 end if;
 answer:=public.hr_process_contract_reconciliation_case(
  v.organization_id,recon,v.owner_id,'REJECT',
  'No se puede rechazar un caso cuando tiene un ajuste firmado y aplicado');
 if answer->>'status'<>'COMPENSATION_DISPOSITION_REQUIRED' or
  (select status from public.hr_contract_reconciliation_cases where id=recon)<>'OPEN' then
  raise exception 'QA_APPROVED_COMPENSATION_CASE_REJECTED %',answer;
 end if;
 answer:=public.hr_process_contract_reconciliation_case(
  v.organization_id,recon,v.owner_id,'RETRY_SAFE',
  'No se puede redatar automáticamente con compensaciones autorizadas');
 if answer->>'status'<>'COMPENSATION_DISPOSITION_REQUIRED' then
  raise exception 'QA_COMPENSATED_DATE_RETRY_ALLOWED %',answer;
 end if;
 raise notice 'QA_RETROACTIVE_APPLICATION_SCOPED_IDEMPOTENT_AND_NO_PAYROLL';
end $qa$;
rollback;