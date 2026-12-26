-- QA regression for immutable, idempotent payroll-safe shift evidence capture.
BEGIN;
DO $qa$
DECLARE v_tenant uuid; v_admin uuid; v_worker uuid; v_shift uuid;
  first_run jsonb; retry_run jsonb; overlap_run jsonb; v_count integer;
BEGIN
 select id into v_admin from auth.users order by id limit 1;
 insert into public.organizations(name) values('QA Shift Evidence Capture Fixture')
 returning id into v_tenant;
 insert into public.organization_memberships(organization_id,user_id,role,display_name,active)
 values(v_tenant,v_admin,'admin','QA Admin',true);
 insert into public.tt_employees(organization_id,employee_number,display_name,timezone,hired_on)
 values(v_tenant,'QA-REC-923','QA Evidence','UTC','2023-01-01')
 returning id into v_worker;
 insert into public.tt_shifts_scheduled(organization_id,employee_id,start_utc,end_utc,expected_break_minutes)
 values(v_tenant,v_worker,'2026-10-20T09:00:00Z','2026-10-20T17:00:00Z',0)
 returning id into v_shift;
 insert into public.tt_work_sessions(organization_id,employee_id,scheduled_shift_id,clock_in_utc,clock_out_utc,state,work_date_local)
 values(v_tenant,v_worker,v_shift,'2026-10-20T09:00:00Z','2026-10-20T17:00:00Z','COMPLETED','2026-10-20');
 first_run:=public.leave_capture_shift_reconciliation(v_tenant,v_shift,v_admin);
 if first_run->>'state'<>'COVERED' or (first_run->>'presenceMinutes')::integer<>480
 then raise exception 'SHIFT_EVIDENCE_INVALID';end if;
 retry_run:=public.leave_capture_shift_reconciliation(v_tenant,v_shift,v_admin);
 if retry_run->>'id'<>first_run->>'id' or retry_run->>'replayed'<>'true'
 then raise exception 'SHIFT_EVIDENCE_IDEMPOTENCY_FAILED';end if;
 begin
  update public.leave_shift_reconciliation_runs set presence_minutes=0 where shift_id=v_shift;
  raise exception 'IMMUTABLE_EVIDENCE_REWRITTEN';
 exception when sqlstate '55000' then null;end;
 insert into public.tt_work_sessions(organization_id,employee_id,scheduled_shift_id,clock_in_utc,clock_out_utc,state,work_date_local)
 values(v_tenant,v_worker,v_shift,'2026-10-20T10:00:00Z','2026-10-20T11:00:00Z','COMPLETED','2026-10-20');
 overlap_run:=public.leave_capture_shift_reconciliation(v_tenant,v_shift,v_admin);
 if overlap_run->>'state'<>'REQUIRES_REVIEW' or
    (overlap_run->>'hasOverlap')::boolean is distinct from true or
    overlap_run->>'id'=first_run->>'id'
 then raise exception 'SHIFT_EVIDENCE_OVERLAP_NOT_DETECTED';end if;
 select count(*) into v_count from public.leave_shift_reconciliation_runs
 where tenant_id=v_tenant and shift_id=v_shift;
 if v_count<>2 then raise exception 'SHIFT_EVIDENCE_HISTORY_LOST';end if;
 SET CONSTRAINTS ALL IMMEDIATE;
END $qa$;
ROLLBACK;
