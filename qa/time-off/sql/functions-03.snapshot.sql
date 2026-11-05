-- SNAPSHOT ONLY - NOT A PRODUCTION MIGRATION
-- Exported from isolated Supabase QA (2026-11-05)
-- Requires core PR #584; verify dependencies and reauthor reviewed migrations.
-- Functions alphabetized for review, NOT for migration execution.

-- qa_leave_replace_full_day(uuid,uuid,uuid,date,date,text,text,uuid)
CREATE OR REPLACE FUNCTION public.qa_leave_replace_full_day(p_org uuid, p_actor uuid, p_old_request uuid, p_new_start date, p_new_end date, p_kind text, p_reason text, p_idempotency uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
DECLARE
 v_old public.leave_requests%rowtype;v_emp_user uuid;v_zone text;
 v_today date;v_fingerprint text;v_event public.qa_leave_request_changes%rowtype;
 v_cancel_key uuid;v_submit_key uuid;v_replacement jsonb;v_new_id uuid;
BEGIN
 IF p_org IS NULL OR p_actor IS NULL OR p_old_request IS NULL OR p_idempotency IS NULL
    OR p_new_start IS NULL OR p_new_end IS NULL
    OR p_new_end<p_new_start OR p_kind NOT IN ('DAY','RANGE','CALENDAR')
    OR p_reason IS NULL OR length(p_reason)>500
 THEN RAISE EXCEPTION 'INVALID_REPLACEMENT_INPUT'; END IF;
 IF (p_kind='DAY' AND p_new_start<>p_new_end)
    OR (p_kind='RANGE' AND p_new_end-p_new_start NOT BETWEEN 1 AND 6)
    OR (p_kind='CALENDAR' AND p_new_end-p_new_start NOT BETWEEN 1 AND 29)
 THEN RAISE EXCEPTION 'INVALID_REPLACEMENT_RANGE'; END IF;
 IF NOT EXISTS(
  SELECT 1 FROM public.organizations o
  JOIN public.organization_memberships m ON m.organization_id=o.id
  JOIN public.profiles pr ON pr.id=m.user_id
  WHERE o.id=p_org AND o.active AND m.user_id=p_actor AND m.active
    AND pr.status::text='active' AND pr.deleted_at IS NULL
 ) OR NOT COALESCE(codezero_private.company_member_access_allowed(p_org,p_actor),false)
 THEN RAISE EXCEPTION 'FORBIDDEN'; END IF;
 SELECT * INTO v_old FROM public.leave_requests r
 WHERE r.tenant_id=p_org AND r.id=p_old_request FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'LEAVE_REQUEST_NOT_FOUND'; END IF;
 SELECT e.user_id,COALESCE(e.timezone,b.timezone,settings.default_timezone)
 INTO v_emp_user,v_zone FROM public.tt_employees e
 LEFT JOIN public.tt_branches b ON b.organization_id=e.organization_id AND b.id=e.branch_id
 LEFT JOIN public.tt_organization_settings settings ON settings.organization_id=e.organization_id
 WHERE e.organization_id=p_org AND e.id=v_old.employee_id AND e.active;
 IF v_emp_user IS DISTINCT FROM p_actor OR v_zone IS NULL
 THEN RAISE EXCEPTION 'ONLY_EMPLOYEE_CAN_REPLACE'; END IF;
 v_fingerprint:=md5(jsonb_build_object(
  'org',p_org,'actor',p_actor,'old',p_old_request,'start',p_new_start,
  'end',p_new_end,'kind',p_kind,'reason',p_reason)::text);
 SELECT * INTO v_event FROM public.qa_leave_request_changes e
 WHERE e.tenant_id=p_org AND e.idempotency_key=p_idempotency;
 IF FOUND THEN
   IF v_event.actor_id<>p_actor OR v_event.old_request_id<>p_old_request
    OR v_event.request_fingerprint<>v_fingerprint
   THEN RAISE EXCEPTION 'IDEMPOTENCY_KEY_REUSED'; END IF;
   RETURN jsonb_build_object('oldRequestId',p_old_request,
     'newRequestId',v_event.new_request_id,'status','REPLACED',
     'replayed',true,'QAOnly',true);
 END IF;
 v_today:=(now() AT TIME ZONE v_zone)::date;
 IF v_old.status NOT IN ('PENDING_APPROVAL','APPROVED')
  OR v_old.start_date<=v_today OR p_new_start<=v_today OR p_new_end>v_today+90
  OR v_old.start_day_portion<>'FULL_DAY' OR v_old.end_day_portion<>'FULL_DAY'
  OR v_old.requested_hours_per_day IS NOT NULL
 THEN RAISE EXCEPTION 'REPLACEMENT_REQUIRES_FUTURE_FULL_DAY_LEAVE'; END IF;
 IF EXISTS(SELECT 1 FROM public.qa_leave_request_changes c
    WHERE c.tenant_id=p_org AND c.old_request_id=p_old_request)
 THEN RAISE EXCEPTION 'REQUEST_ALREADY_REPLACED'; END IF;
 -- Do not detach medical records, reviews or partial reconciliation evidence.
 IF EXISTS(SELECT 1 FROM public.qa_leave_document_metadata d
    WHERE d.tenant_id=p_org AND d.request_id=p_old_request)
 OR EXISTS(SELECT 1 FROM public.leave_request_intervals i
    WHERE i.tenant_id=p_org AND i.request_id=p_old_request)
 OR EXISTS(SELECT 1 FROM public.leave_shift_reconciliation_runs rr
    WHERE rr.tenant_id=p_org AND rr.employee_id=v_old.employee_id
      AND rr.shift_id IN (
       SELECT s.id FROM public.tt_shifts_scheduled s
       WHERE s.organization_id=p_org AND s.employee_id=v_old.employee_id
        AND (s.start_utc AT TIME ZONE v_zone)::date
            BETWEEN v_old.start_date AND v_old.end_date))
 THEN RAISE EXCEPTION 'EVIDENCE_REQUIRES_MANUAL_REVIEW'; END IF;
 IF EXISTS(
   SELECT 1 FROM public.tt_work_sessions w
   WHERE w.organization_id=p_org AND w.employee_id=v_old.employee_id
     AND w.clock_in_utc IS NOT NULL
     AND (w.work_date_local BETWEEN v_old.start_date AND v_old.end_date
       OR (w.clock_in_utc AT TIME ZONE v_zone)::date
        BETWEEN v_old.start_date AND v_old.end_date)
 ) OR EXISTS(
   SELECT 1 FROM public.tt_time_punches_raw pp
   WHERE pp.organization_id=p_org AND pp.employee_id=v_old.employee_id
    AND (pp.recorded_at_utc AT TIME ZONE v_zone)::date
       BETWEEN v_old.start_date AND v_old.end_date
 ) THEN RAISE EXCEPTION 'ATTENDANCE_REQUIRES_RECONCILIATION'; END IF;
 v_cancel_key:=md5('qa-change-cancel-'||p_idempotency::text)::uuid;
 v_submit_key:=md5('qa-change-submit-'||p_idempotency::text)::uuid;
 -- All effects live in this single PostgreSQL function call/transaction.
 -- If the replacement cannot reserve a balance, cancellation is rolled back.
 PERFORM public.leave_cancel_request(p_org,p_old_request,p_actor,
  'Cambio de fechas solicitado por empleado (QA)',v_cancel_key);
 IF p_kind='DAY' THEN
  v_replacement:=public.qa_leave_employee_create_one_day(
    p_org,p_actor,v_old.policy_id,p_new_start,p_reason,v_submit_key);
 ELSIF p_kind='RANGE' THEN
  v_replacement:=public.qa_leave_employee_create_range(
    p_org,p_actor,v_old.policy_id,p_new_start,p_new_end,p_reason,v_submit_key);
 ELSE
  v_replacement:=public.qa_leave_employee_submit_calendar_range(
    p_org,p_actor,v_old.policy_id,p_new_start,p_new_end,p_reason,v_submit_key);
 END IF;
 v_new_id:=(v_replacement->>'requestId')::uuid;
 IF v_new_id IS NULL THEN RAISE EXCEPTION 'REPLACEMENT_NOT_CONFIRMED'; END IF;
 INSERT INTO public.qa_leave_request_changes(
   tenant_id,old_request_id,new_request_id,actor_id,idempotency_key,
   request_fingerprint,change_kind,cancel_idempotency_key,
   submit_idempotency_key,reason
 ) VALUES(p_org,p_old_request,v_new_id,p_actor,p_idempotency,v_fingerprint,
   p_kind,v_cancel_key,v_submit_key,p_reason);
 RETURN jsonb_build_object('oldRequestId',p_old_request,'oldStatus','CANCELLED',
  'newRequestId',v_new_id,'newStatus','PENDING_APPROVAL',
  'replayed',false,'QAOnly',true,'refreshBalance',true,
  'atomic',true,'noPayroll',true);
END $function$

-- qa_leave_replace_partial(uuid,uuid,uuid,date,text,numeric,text,uuid)
CREATE OR REPLACE FUNCTION public.qa_leave_replace_partial(p_org uuid, p_actor uuid, p_old_request uuid, p_new_day date, p_new_mode text, p_new_hours numeric, p_reason text, p_idempotency uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
DECLARE
 previous public.leave_requests%rowtype;
 previous_interval public.leave_request_intervals%rowtype;
 employee_user uuid;employee_zone text;today_local date;
 fingerprint text;existing_change public.qa_leave_request_changes%rowtype;
 cancel_key uuid;submit_key uuid;created jsonb;new_id uuid;new_interval uuid;
BEGIN
 IF p_org IS NULL OR p_actor IS NULL OR p_old_request IS NULL
  OR p_new_day IS NULL OR p_idempotency IS NULL OR p_reason IS NULL
  OR length(p_reason)>500 OR p_new_mode NOT IN
    ('HALF_DAY_AM','HALF_DAY_PM','HOURLY_START','HOURLY_END')
  OR (p_new_mode LIKE 'HALF_DAY%' AND p_new_hours IS NOT NULL)
  OR (p_new_mode LIKE 'HOURLY%' AND
    (p_new_hours IS NULL OR p_new_hours<0.5 OR p_new_hours>12
      OR p_new_hours*60<>round(p_new_hours*60)))
 THEN RAISE EXCEPTION 'INVALID_PARTIAL_REPLACEMENT'; END IF;
 IF NOT EXISTS(
   SELECT 1 FROM public.organizations o
   JOIN public.organization_memberships m ON m.organization_id=o.id
   JOIN public.profiles p ON p.id=m.user_id
   WHERE o.id=p_org AND o.active AND m.user_id=p_actor AND m.active
    AND p.status::text='active' AND p.deleted_at IS NULL
 ) OR NOT coalesce(codezero_private.company_member_access_allowed(p_org,p_actor),false)
 THEN RAISE EXCEPTION 'FORBIDDEN'; END IF;
 SELECT r.* INTO previous FROM public.leave_requests r
 WHERE r.tenant_id=p_org AND r.id=p_old_request FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'LEAVE_REQUEST_NOT_FOUND'; END IF;
 SELECT e.user_id,coalesce(e.timezone,b.timezone,settings.default_timezone)
 INTO employee_user,employee_zone FROM public.tt_employees e
 LEFT JOIN public.tt_branches b ON b.organization_id=e.organization_id AND b.id=e.branch_id
 LEFT JOIN public.tt_organization_settings settings ON settings.organization_id=e.organization_id
 WHERE e.organization_id=p_org AND e.id=previous.employee_id AND e.active
    AND (e.terminated_on IS NULL OR e.terminated_on>=p_new_day);
 IF employee_user IS DISTINCT FROM p_actor OR employee_zone IS NULL
 THEN RAISE EXCEPTION 'ONLY_EMPLOYEE_CAN_REPLACE'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(p_org::text||previous.employee_id::text,0));
 fingerprint:=md5(jsonb_build_object('org',p_org,'actor',p_actor,'old',p_old_request,
   'newDay',p_new_day,'mode',p_new_mode,'hours',p_new_hours,'reason',p_reason)::text);
 SELECT * INTO existing_change FROM public.qa_leave_request_changes c
 WHERE c.tenant_id=p_org AND c.idempotency_key=p_idempotency;
 IF FOUND THEN
  IF existing_change.old_request_id<>p_old_request OR existing_change.actor_id<>p_actor
     OR existing_change.request_fingerprint<>fingerprint OR existing_change.change_kind<>'PARTIAL'
  THEN RAISE EXCEPTION 'IDEMPOTENCY_KEY_REUSED'; END IF;
  RETURN jsonb_build_object('oldRequestId',p_old_request,
   'newRequestId',existing_change.new_request_id,'replayed',true,
   'newStatus','PENDING_APPROVAL','QAOnly',true,'atomic',true);
 END IF;
 today_local:=(now() AT TIME ZONE employee_zone)::date;
 IF previous.status NOT IN ('PENDING_APPROVAL','APPROVED')
  OR previous.start_date<>previous.end_date OR previous.start_date<=today_local
  OR p_new_day<=today_local OR p_new_day>today_local+90
  OR (previous.start_day_portion='FULL_DAY' AND previous.end_day_portion='FULL_DAY'
      AND previous.requested_hours_per_day IS NULL)
 THEN RAISE EXCEPTION 'PARTIAL_REPLACEMENT_REQUIRES_FUTURE_INTERVAL'; END IF;
 SELECT i.* INTO previous_interval FROM public.leave_request_intervals i
 WHERE i.tenant_id=p_org AND i.request_id=p_old_request
   AND i.employee_id=previous.employee_id;
 IF NOT FOUND THEN RAISE EXCEPTION 'ORIGINAL_PARTIAL_INTERVAL_NOT_FOUND'; END IF;
 IF EXISTS(SELECT 1 FROM public.qa_leave_request_changes c
   WHERE c.tenant_id=p_org AND c.old_request_id=p_old_request)
 THEN RAISE EXCEPTION 'REQUEST_ALREADY_REPLACED'; END IF;
 IF EXISTS(SELECT 1 FROM public.qa_leave_document_metadata d
   WHERE d.tenant_id=p_org AND d.request_id=p_old_request)
  OR EXISTS(SELECT 1 FROM public.leave_shift_reconciliation_runs rr
   WHERE rr.tenant_id=p_org AND rr.shift_id=previous_interval.shift_id)
  OR EXISTS(SELECT 1 FROM public.qa_leave_full_day_reconciliation_runs rr
   WHERE rr.tenant_id=p_org AND rr.shift_id=previous_interval.shift_id)
  OR EXISTS(SELECT 1 FROM public.leave_shift_change_alerts alert
   WHERE alert.tenant_id=p_org AND alert.shift_id=previous_interval.shift_id)
 THEN RAISE EXCEPTION 'EVIDENCE_OR_SHIFT_CHANGE_REQUIRES_HR_REVIEW'; END IF;

 -- Neither original nor replacement day may already have recorded attendance.
 IF EXISTS(SELECT 1 FROM public.tt_work_sessions w
    WHERE w.organization_id=p_org AND w.employee_id=previous.employee_id
      AND w.clock_in_utc IS NOT NULL
      AND (w.work_date_local IN (previous.start_date,p_new_day)
        OR (w.clock_in_utc AT TIME ZONE employee_zone)::date
           IN (previous.start_date,p_new_day)))
  OR EXISTS(SELECT 1 FROM public.tt_time_punches_raw punch
    WHERE punch.organization_id=p_org AND punch.employee_id=previous.employee_id
      AND (punch.recorded_at_utc AT TIME ZONE employee_zone)::date
       IN (previous.start_date,p_new_day))
 THEN RAISE EXCEPTION 'ATTENDANCE_REQUIRES_HR_RECONCILIATION'; END IF;

 cancel_key:=md5('qa-replace-partial-cancel:'||p_idempotency::text)::uuid;
 submit_key:=md5('qa-replace-partial-create:'||p_idempotency::text)::uuid;

 -- All effects in one DB statement: a failed replacement rolls back cancellation,
 -- all ledger postings, pending-step cancellations and interval insertion.
 PERFORM public.leave_cancel_request(p_org,p_old_request,p_actor,
  'Cambio de ausencia parcial solicitado en QA',cancel_key);
 created:=public.qa_leave_employee_create_partial(
  p_org,p_actor,previous.policy_id,p_new_day,p_new_mode,p_new_hours,p_reason,submit_key);
 new_id:=(created->>'requestId')::uuid;
 IF new_id IS NULL THEN RAISE EXCEPTION 'PARTIAL_REPLACEMENT_NOT_CREATED'; END IF;
 SELECT i.id INTO new_interval FROM public.leave_request_intervals i
 WHERE i.tenant_id=p_org AND i.request_id=new_id AND i.employee_id=previous.employee_id;
 IF new_interval IS NULL THEN RAISE EXCEPTION 'NEW_PARTIAL_INTERVAL_MISSING'; END IF;
 INSERT INTO public.qa_leave_request_changes(
  tenant_id,old_request_id,new_request_id,actor_id,idempotency_key,
  request_fingerprint,change_kind,cancel_idempotency_key,submit_idempotency_key,reason)
 VALUES(p_org,p_old_request,new_id,p_actor,p_idempotency,
    fingerprint,'PARTIAL',cancel_key,submit_key,p_reason);
 RETURN jsonb_build_object('oldRequestId',p_old_request,'oldStatus','CANCELLED',
   'newRequestId',new_id,'newStatus','PENDING_APPROVAL',
   'intervalId',new_interval,'replayed',false,'QAOnly',true,
   'atomic',true,'refreshBalance',true,'noPayroll',true);
END $function$

-- qa_leave_request_list(uuid,uuid,uuid,integer,timestamp with time zone,uuid)
CREATE OR REPLACE FUNCTION public.qa_leave_request_list(p_org uuid, p_actor uuid, p_employee uuid, p_limit integer DEFAULT 30, p_before_created timestamp with time zone DEFAULT NULL::timestamp with time zone, p_before_id uuid DEFAULT NULL::uuid)
 RETURNS TABLE(id uuid, policy_id uuid, policy_name text, start_date date, end_date date, status text, net_deductible_units numeric, created_at timestamp with time zone, approved_at timestamp with time zone)
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
BEGIN
 IF p_org IS NULL OR p_actor IS NULL OR p_employee IS NULL
 OR p_limit IS NULL OR p_limit NOT BETWEEN 1 AND 50
 OR (p_before_created IS NULL) <> (p_before_id IS NULL)
 THEN RAISE EXCEPTION 'INVALID_LEAVE_LIST_QUERY'; END IF;
 IF NOT EXISTS (
   SELECT 1 FROM public.organizations o
   JOIN public.organization_memberships m ON m.organization_id=o.id
   JOIN public.profiles p ON p.id=m.user_id
   JOIN public.tt_employees e ON e.organization_id=o.id
   WHERE o.id=p_org AND o.active AND m.user_id=p_actor AND m.active
   AND p.status::text='active' AND p.deleted_at IS NULL
   AND e.id=p_employee AND (e.user_id=p_actor OR m.role IN ('owner','admin'))
 ) OR NOT COALESCE(codezero_private.company_member_access_allowed(p_org,p_actor),false)
 THEN RAISE EXCEPTION 'FORBIDDEN'; END IF;
 RETURN QUERY
 SELECT r.id,r.policy_id,p.name::text,r.start_date,r.end_date,r.status::text,
   r.net_deductible_units,r.created_at,r.approved_at
 FROM public.leave_requests r JOIN public.time_off_policies p
 ON p.id=r.policy_id AND p.tenant_id=r.tenant_id
 WHERE r.tenant_id=p_org AND r.employee_id=p_employee
 AND (p_before_created IS NULL OR (r.created_at,r.id)<(p_before_created,p_before_id))
 ORDER BY r.created_at DESC,r.id DESC LIMIT p_limit;
END $function$

-- qa_leave_retroactive_propose(uuid,uuid,uuid,numeric,text,uuid)
CREATE OR REPLACE FUNCTION public.qa_leave_retroactive_propose(p_org uuid, p_actor uuid, p_case uuid, p_delta numeric, p_reason text, p_key uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
DECLARE
 c public.qa_leave_exception_cases%rowtype;
 r public.leave_requests%rowtype;
 previous public.qa_leave_retroactive_proposals%rowtype;
 last_action text; new_id uuid;
BEGIN
 IF p_org IS NULL OR p_actor IS NULL OR p_case IS NULL OR p_key IS NULL
   OR p_delta IS NULL OR p_delta NOT BETWEEN -30 AND 30
   OR p_reason IS NULL OR length(btrim(p_reason)) NOT BETWEEN 20 AND 500
 THEN RAISE EXCEPTION 'INVALID_RETROACTIVE_PROPOSAL'; END IF;
 IF NOT EXISTS(
   SELECT 1 FROM public.organizations o
   JOIN public.organization_memberships m ON m.organization_id=o.id
   JOIN public.profiles p ON p.id=m.user_id
   WHERE o.id=p_org AND o.active AND m.active AND m.user_id=p_actor
     AND m.role IN ('owner','admin') AND p.status::text='active' AND p.deleted_at IS NULL
 ) OR NOT COALESCE(codezero_private.company_member_access_allowed(p_org,p_actor),false)
 THEN RAISE EXCEPTION 'FORBIDDEN'; END IF;
 SELECT * INTO c FROM public.qa_leave_exception_cases
 WHERE tenant_id=p_org AND id=p_case FOR KEY SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'EXCEPTION_CASE_NOT_FOUND'; END IF;
 IF c.requested_by_actor_id=p_actor OR
   c.case_type NOT IN ('LEAVE_ALREADY_STARTED','ATTENDANCE_DISCREPANCY')
 THEN RAISE EXCEPTION 'RETROACTIVE_CASE_NOT_ELIGIBLE'; END IF;
 SELECT * INTO r FROM public.leave_requests
 WHERE tenant_id=p_org AND id=c.request_id AND employee_id=c.employee_id FOR KEY SHARE;
 IF NOT FOUND OR r.status NOT IN ('APPROVED','CANCELLED')
 THEN RAISE EXCEPTION 'RETROACTIVE_LEAVE_STATUS_NOT_ELIGIBLE'; END IF;
 SELECT e.action INTO last_action FROM public.qa_leave_exception_events e
 WHERE e.tenant_id=p_org AND e.case_id=p_case ORDER BY e.id DESC LIMIT 1;
 IF last_action IS DISTINCT FROM 'ESCALATE_MANUAL_CORRECTION'
 THEN RAISE EXCEPTION 'HR_ESCALATION_REQUIRED'; END IF;
 IF c.case_type='LEAVE_ALREADY_STARTED' AND
   r.start_date>(current_timestamp AT TIME ZONE COALESCE((
      SELECT COALESCE(emp.timezone,br.timezone,settings.default_timezone)
      FROM public.tt_employees emp
      LEFT JOIN public.tt_branches br ON br.organization_id=emp.organization_id AND br.id=emp.branch_id
      LEFT JOIN public.tt_organization_settings settings ON settings.organization_id=emp.organization_id
      WHERE emp.organization_id=p_org AND emp.id=c.employee_id
   ),'UTC'))::date
 THEN RAISE EXCEPTION 'LEAVE_HAS_NOT_STARTED'; END IF;

 PERFORM pg_advisory_xact_lock(hashtextextended('retroactive:'||p_org::text||p_case::text,0));
 SELECT * INTO previous FROM public.qa_leave_retroactive_proposals q
 WHERE q.tenant_id=p_org AND q.idempotency_key=p_key;
 IF FOUND THEN
   IF previous.case_id<>p_case OR previous.proposed_by_actor_id<>p_actor
    OR previous.proposed_delta_units<>p_delta OR previous.reason<>btrim(p_reason)
   THEN RAISE EXCEPTION 'IDEMPOTENCY_KEY_REUSED'; END IF;
   RETURN jsonb_build_object('proposalId',previous.id,'state','PROPOSED',
     'replayed',true,'QAOnly',true,'posted',false);
 END IF;
 IF EXISTS(SELECT 1 FROM public.qa_leave_retroactive_proposals q
    WHERE q.tenant_id=p_org AND q.case_id=p_case)
 THEN RAISE EXCEPTION 'CASE_ALREADY_HAS_ADJUSTMENT_PROPOSAL'; END IF;
 INSERT INTO public.qa_leave_retroactive_proposals(
 tenant_id,case_id,request_id,employee_id,proposed_delta_units,
 reason,proposed_by_actor_id,idempotency_key)
 VALUES(p_org,p_case,c.request_id,c.employee_id,p_delta,btrim(p_reason),p_actor,p_key)
 RETURNING id INTO new_id;
 RETURN jsonb_build_object('proposalId',new_id,'state','AWAITING_FIRST_HR_REVIEW',
   'proposedDeltaUnits',p_delta,'posted',false,'ledgerUnaffected',true,'QAOnly',true,'replayed',false);
END $function$

-- qa_leave_retroactive_queue(uuid,uuid,integer)
CREATE OR REPLACE FUNCTION public.qa_leave_retroactive_queue(p_org uuid, p_actor uuid, p_limit integer DEFAULT 30)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
DECLARE
 records jsonb;
BEGIN
 IF p_org IS NULL OR p_actor IS NULL OR p_limit IS NULL OR p_limit NOT BETWEEN 1 AND 50
 THEN RAISE EXCEPTION 'INVALID_RETROACTIVE_QUEUE'; END IF;
 IF NOT EXISTS(
   SELECT 1 FROM public.organizations o
   JOIN public.organization_memberships m ON m.organization_id=o.id
   JOIN public.profiles p ON p.id=m.user_id
   WHERE o.id=p_org AND o.active AND m.active AND m.user_id=p_actor
    AND m.role IN ('owner','admin') AND p.status::text='active' AND p.deleted_at IS NULL
 ) OR NOT coalesce(codezero_private.company_member_access_allowed(p_org,p_actor),false)
 THEN RAISE EXCEPTION 'FORBIDDEN'; END IF;
 SELECT coalesce(jsonb_agg(jsonb_build_object(
  'proposalId',q.id,'caseId',q.case_id,'requestId',q.request_id,
  'deltaUnits',q.proposed_delta_units,'reason',q.reason,
  'proposedAt',q.created_at,'reviewCount',coalesce(reviews.count,0),
  'state',CASE WHEN coalesce(reviews.rejected,false) THEN 'REJECTED'
     WHEN coalesce(reviews.count,0)=2 THEN 'AUTHORIZED_FOR_MANUAL_POSTING'
     WHEN coalesce(reviews.count,0)=1 THEN 'AWAITING_INDEPENDENT_OWNER_APPROVAL'
     ELSE 'AWAITING_FIRST_HR_REVIEW' END,
  'posted',false) ORDER BY q.created_at DESC),'[]'::jsonb) INTO records
 FROM (
 SELECT * FROM public.qa_leave_retroactive_proposals q
 WHERE q.tenant_id=p_org ORDER BY q.created_at DESC LIMIT p_limit
 ) q
 LEFT JOIN LATERAL(
 SELECT count(*)::int count,bool_or(s.decision='REJECT') rejected
 FROM public.qa_leave_retroactive_signoffs s
 WHERE s.tenant_id=p_org AND s.proposal_id=q.id
 ) reviews ON TRUE;
 RETURN jsonb_build_object('proposals',records,'QAOnly',true,'readOnly',true);
END $function$

-- qa_leave_retroactive_sign(uuid,uuid,uuid,text,text,uuid)
CREATE OR REPLACE FUNCTION public.qa_leave_retroactive_sign(p_org uuid, p_actor uuid, p_proposal uuid, p_decision text, p_reason text, p_key uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
DECLARE
 q public.qa_leave_retroactive_proposals%rowtype;
 c public.qa_leave_exception_cases%rowtype;
 old public.qa_leave_retroactive_signoffs%rowtype;
 previous_step public.qa_leave_retroactive_signoffs%rowtype;
 total integer; v_role text; v_step integer; new_id bigint;
BEGIN
 IF p_org IS NULL OR p_actor IS NULL OR p_proposal IS NULL OR p_key IS NULL
    OR p_decision NOT IN ('ENDORSE','REJECT')
    OR p_reason IS NULL OR length(btrim(p_reason)) NOT BETWEEN 20 AND 500
 THEN RAISE EXCEPTION 'INVALID_RETROACTIVE_SIGNOFF'; END IF;
 SELECT m.role INTO v_role
 FROM public.organizations o
 JOIN public.organization_memberships m ON m.organization_id=o.id
 JOIN public.profiles p ON p.id=m.user_id
 WHERE o.id=p_org AND o.active AND m.active AND m.user_id=p_actor
  AND m.role IN ('owner','admin') AND p.status::text='active' AND p.deleted_at IS NULL;
 IF v_role IS NULL OR
   NOT COALESCE(codezero_private.company_member_access_allowed(p_org,p_actor),false)
 THEN RAISE EXCEPTION 'FORBIDDEN'; END IF;
 SELECT * INTO q FROM public.qa_leave_retroactive_proposals
 WHERE tenant_id=p_org AND id=p_proposal FOR KEY SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'RETROACTIVE_PROPOSAL_NOT_FOUND'; END IF;
 SELECT * INTO c FROM public.qa_leave_exception_cases
 WHERE tenant_id=p_org AND id=q.case_id;
 IF NOT FOUND OR p_actor=q.proposed_by_actor_id OR p_actor=c.requested_by_actor_id
 THEN RAISE EXCEPTION 'SEPARATION_OF_DUTIES_REQUIRED'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('retroactive-sign:'||p_org::text||p_proposal::text,0));
 SELECT * INTO old FROM public.qa_leave_retroactive_signoffs
 WHERE tenant_id=p_org AND idempotency_key=p_key;
 IF FOUND THEN
  IF old.proposal_id<>p_proposal OR old.actor_id<>p_actor OR
     old.decision<>p_decision OR old.reason<>btrim(p_reason)
  THEN RAISE EXCEPTION 'IDEMPOTENCY_KEY_REUSED'; END IF;
  RETURN jsonb_build_object('eventId',old.id,'decision',old.decision,
      'replayed',true,'posted',false,'QAOnly',true);
 END IF;
 SELECT count(*) INTO total FROM public.qa_leave_retroactive_signoffs
 WHERE tenant_id=p_org AND proposal_id=p_proposal;
 IF total>=2 OR EXISTS(SELECT 1 FROM public.qa_leave_retroactive_signoffs
    WHERE tenant_id=p_org AND proposal_id=p_proposal AND decision='REJECT')
 THEN RAISE EXCEPTION 'RETROACTIVE_PROPOSAL_ALREADY_FINAL'; END IF;
 IF total=0 THEN
   v_step:=1;
 ELSE
   SELECT * INTO previous_step FROM public.qa_leave_retroactive_signoffs
   WHERE tenant_id=p_org AND proposal_id=p_proposal AND step_number=1;
   IF NOT FOUND OR previous_step.decision<>'ENDORSE' OR
      previous_step.actor_id=p_actor OR v_role<>'owner'
   THEN RAISE EXCEPTION 'INDEPENDENT_OWNER_SECOND_APPROVAL_REQUIRED'; END IF;
   v_step:=2;
 END IF;
 INSERT INTO public.qa_leave_retroactive_signoffs(
 tenant_id,proposal_id,actor_id,step_number,decision,reason,idempotency_key)
 VALUES(p_org,p_proposal,p_actor,v_step,p_decision,btrim(p_reason),p_key)
 RETURNING id INTO new_id;
 RETURN jsonb_build_object('eventId',new_id,'decision',p_decision,
   'step',v_step,
   'state',CASE WHEN p_decision='REJECT' THEN 'REJECTED'
       WHEN v_step=2 THEN 'AUTHORIZED_FOR_MANUAL_POSTING'
       ELSE 'AWAITING_INDEPENDENT_OWNER_APPROVAL' END,
   'posted',false,'payrollUnaffected',true,'ledgerUnaffected',true,'QAOnly',true,'replayed',false);
END $function$

-- qa_leave_shift_alert_review(uuid,uuid,uuid,text,text,uuid)
CREATE OR REPLACE FUNCTION public.qa_leave_shift_alert_review(p_org uuid, p_actor uuid, p_alert uuid, p_action text, p_reason text, p_idempotency uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
DECLARE v_proposer uuid;v_emp_user uuid;
BEGIN
 IF p_org IS NULL OR p_actor IS NULL OR p_alert IS NULL OR p_idempotency IS NULL
  OR p_action NOT IN ('ACKNOWLEDGED_FOR_MANUAL_REVIEW','ESCALATED_FOR_CORRECTION')
  OR p_reason IS NULL OR length(btrim(p_reason)) NOT BETWEEN 10 AND 1000
 THEN RAISE EXCEPTION 'INVALID_SHIFT_ALERT_REVIEW'; END IF;
 IF NOT EXISTS(
   SELECT 1 FROM public.organizations org
   JOIN public.organization_memberships m ON m.organization_id=org.id
   JOIN public.profiles profile ON profile.id=m.user_id
   WHERE org.id=p_org AND org.active AND m.user_id=p_actor AND m.active
     AND m.role IN ('owner','admin')
     AND profile.status::text='active' AND profile.deleted_at IS NULL
 ) OR NOT COALESCE(codezero_private.company_member_access_allowed(p_org,p_actor),false)
 THEN RAISE EXCEPTION 'FORBIDDEN'; END IF;
 SELECT a.proposed_by_actor_id,e.user_id INTO v_proposer,v_emp_user
 FROM public.leave_shift_change_alerts a
 JOIN public.tt_shifts_scheduled s ON s.organization_id=a.tenant_id AND s.id=a.shift_id
 JOIN public.tt_employees e ON e.organization_id=s.organization_id AND e.id=s.employee_id
 WHERE a.tenant_id=p_org AND a.id=p_alert;
 IF NOT FOUND THEN RAISE EXCEPTION 'SHIFT_ALERT_NOT_FOUND'; END IF;
 IF p_actor=v_proposer OR p_actor=v_emp_user
 THEN RAISE EXCEPTION 'SELF_SHIFT_REVIEW_BLOCKED'; END IF;
 RETURN public.leave_review_shift_change(p_org,p_alert,p_actor,p_action,btrim(p_reason),p_idempotency);
END $function$

-- qa_leave_shift_alerts(uuid,uuid,integer)
CREATE OR REPLACE FUNCTION public.qa_leave_shift_alerts(p_org uuid, p_actor uuid, p_limit integer DEFAULT 40)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
BEGIN
 IF p_org IS NULL OR p_actor IS NULL OR p_limit IS NULL OR p_limit NOT BETWEEN 1 AND 60
 THEN RAISE EXCEPTION 'INVALID_SHIFT_ALERT_LIST'; END IF;
 IF NOT EXISTS(
   SELECT 1 FROM public.organizations org
   JOIN public.organization_memberships m ON m.organization_id=org.id
   JOIN public.profiles profile ON profile.id=m.user_id
   WHERE org.id=p_org AND org.active AND m.user_id=p_actor AND m.active
    AND m.role IN ('owner','admin')
    AND profile.status::text='active' AND profile.deleted_at IS NULL
 ) OR NOT COALESCE(codezero_private.company_member_access_allowed(p_org,p_actor),false)
 THEN RAISE EXCEPTION 'FORBIDDEN'; END IF;
 RETURN pg_catalog.jsonb_build_object(
   'alerts',public.leave_list_shift_change_alerts(p_org,p_actor,p_limit),
   'readOnly',true,'asOf',now());
END $function$

-- qa_leave_shift_capture(uuid,uuid,uuid)
CREATE OR REPLACE FUNCTION public.qa_leave_shift_capture(p_org uuid, p_shift uuid, p_actor uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
DECLARE v_emp uuid; v_finish timestamptz;v_emp_user uuid;
BEGIN
 IF p_org IS NULL OR p_shift IS NULL OR p_actor IS NULL
 THEN RAISE EXCEPTION 'INVALID_QA_SHIFT_CAPTURE'; END IF;
 IF NOT EXISTS(
   SELECT 1 FROM public.organizations org
   JOIN public.organization_memberships m ON m.organization_id=org.id
   JOIN public.profiles profile ON profile.id=m.user_id
   WHERE org.id=p_org AND org.active AND m.user_id=p_actor AND m.active
     AND m.role IN ('owner','admin')
     AND profile.status::text='active' AND profile.deleted_at IS NULL
 ) OR NOT COALESCE(codezero_private.company_member_access_allowed(p_org,p_actor),false)
 THEN RAISE EXCEPTION 'FORBIDDEN'; END IF;
 SELECT s.employee_id,s.end_utc,e.user_id INTO v_emp,v_finish,v_emp_user
 FROM public.tt_shifts_scheduled s
 JOIN public.tt_employees e ON e.organization_id=s.organization_id AND e.id=s.employee_id
 WHERE s.organization_id=p_org AND s.id=p_shift;
 IF NOT FOUND THEN RAISE EXCEPTION 'SHIFT_NOT_FOUND'; END IF;
 IF v_emp_user=p_actor THEN RAISE EXCEPTION 'SELF_RECONCILIATION_BLOCKED'; END IF;
 IF v_finish>now() THEN RAISE EXCEPTION 'SHIFT_NOT_FINISHED'; END IF;
 IF NOT EXISTS(
    SELECT 1 FROM public.leave_request_intervals i
    JOIN public.leave_requests r ON r.id=i.request_id AND r.tenant_id=i.tenant_id
    WHERE i.tenant_id=p_org AND i.shift_id=p_shift
      AND i.employee_id=v_emp AND r.status='APPROVED'
 ) THEN RAISE EXCEPTION 'FULL_DAY_COVERAGE_REQUIRES_SEPARATE_RECONCILIATION'; END IF;
 IF EXISTS(
    SELECT 1 FROM public.leave_shift_change_alerts alert
    WHERE alert.tenant_id=p_org AND alert.shift_id=p_shift
      AND NOT EXISTS(SELECT 1 FROM public.leave_shift_change_reviews review
        WHERE review.tenant_id=p_org AND review.alert_id=alert.id)
 ) THEN RAISE EXCEPTION 'PENDING_SHIFT_CHANGE_REVIEW'; END IF;
 RETURN public.leave_capture_shift_reconciliation(p_org,p_shift,p_actor);
END $function$

-- qa_leave_shift_queue(uuid,uuid,integer)
CREATE OR REPLACE FUNCTION public.qa_leave_shift_queue(p_org uuid, p_actor uuid, p_limit integer DEFAULT 30)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
DECLARE v_rows jsonb;
BEGIN
 IF p_org IS NULL OR p_actor IS NULL OR p_limit IS NULL OR p_limit NOT BETWEEN 1 AND 50
 THEN RAISE EXCEPTION 'INVALID_QA_SHIFT_QUEUE'; END IF;
 IF NOT EXISTS(
   SELECT 1 FROM public.organizations org
   JOIN public.organization_memberships m ON m.organization_id=org.id
   JOIN public.profiles profile ON profile.id=m.user_id
   WHERE org.id=p_org AND org.active AND m.user_id=p_actor AND m.active
     AND m.role IN ('owner','admin')
     AND profile.status::text='active' AND profile.deleted_at IS NULL
 ) OR NOT COALESCE(codezero_private.company_member_access_allowed(p_org,p_actor),false)
 THEN RAISE EXCEPTION 'FORBIDDEN'; END IF;
 SELECT COALESCE(jsonb_agg(q.item ORDER BY q.sort_start DESC),'[]'::jsonb)
 INTO v_rows FROM (
 SELECT s.start_utc AS sort_start,
  pg_catalog.jsonb_build_object(
   'shiftId',s.id,'requestId',lv.id,
   'employeeId',s.employee_id,'employeeName',emp.display_name,
   'localDate',(s.start_utc AT TIME ZONE tz.zone)::date,
   'nightShift',(s.start_utc AT TIME ZONE tz.zone)::date
                 <> (s.end_utc AT TIME ZONE tz.zone)::date,
   'startUtc',s.start_utc,'endUtc',s.end_utc,
   'expectedBreakMinutes',s.expected_break_minutes,
   'shiftStatus',s.status,
   'finished',s.end_utc<=now(),
   'hasApprovedIntervals',EXISTS(
      SELECT 1 FROM public.leave_request_intervals i
      JOIN public.leave_requests r ON r.id=i.request_id AND r.tenant_id=i.tenant_id
      WHERE i.tenant_id=p_org AND i.shift_id=s.id
        AND i.employee_id=s.employee_id AND r.status='APPROVED'),
   'approvedIntervalMinutes',COALESCE((
      SELECT SUM(EXTRACT(EPOCH FROM i.end_utc-i.start_utc)/60)::integer
      FROM public.leave_request_intervals i
      JOIN public.leave_requests r ON r.id=i.request_id AND r.tenant_id=i.tenant_id
      WHERE i.tenant_id=p_org AND i.shift_id=s.id
        AND i.employee_id=s.employee_id AND r.status='APPROVED'),0),
   'sessionCount',(SELECT count(*) FROM public.tt_work_sessions w
      WHERE w.organization_id=p_org AND w.scheduled_shift_id=s.id
        AND w.employee_id=s.employee_id),
   'openSession',EXISTS(SELECT 1 FROM public.tt_work_sessions w
      WHERE w.organization_id=p_org AND w.scheduled_shift_id=s.id
        AND w.employee_id=s.employee_id AND w.clock_in_utc IS NOT NULL
        AND (w.clock_out_utc IS NULL OR w.state::text NOT IN ('COMPLETED','AUTO_CLOSED_ANOMALY'))),
   'pendingShiftChange',EXISTS(
      SELECT 1 FROM public.leave_shift_change_alerts a
      WHERE a.tenant_id=p_org AND a.shift_id=s.id
        AND NOT EXISTS(
          SELECT 1 FROM public.leave_shift_change_reviews ar
          WHERE ar.tenant_id=a.tenant_id AND ar.alert_id=a.id)),
   'latestReceiptId',last_run.id,
   'latestReceiptState',last_run.state,
   'receiptHasCollision',last_run.has_leave_work_collision,
   'receiptHasOverlap',last_run.has_overlap,
   'receiptUncoveredMinutes',last_run.uncovered_minutes,
   'receiptEvidenceFresh',CASE WHEN last_run.id IS NULL THEN NULL
     ELSE last_run.evidence->'source'
       IS NOT DISTINCT FROM codezero_private.leave_current_reconciliation_source(p_org,s.id) END,
   'correctionDecision',last_decision.decision,
   'fullDayReceiptId',full_day_receipt.id,
   'fullDayReceiptState',full_day_receipt.state,
   'fullDayReceiptFlags',full_day_receipt.flags,
   'fullDayMayCapture',s.end_utc<=now() AND
     NOT EXISTS(SELECT 1 FROM public.leave_request_intervals i
       JOIN public.leave_requests r ON r.id=i.request_id AND r.tenant_id=i.tenant_id
       WHERE i.tenant_id=p_org AND i.shift_id=s.id AND i.employee_id=s.employee_id
         AND r.status='APPROVED')
     AND EXISTS(SELECT 1 FROM public.leave_requests r
       WHERE r.tenant_id=p_org AND r.employee_id=s.employee_id
         AND r.status='APPROVED' AND r.start_day_portion='FULL_DAY'
         AND r.end_day_portion='FULL_DAY' AND r.requested_hours_per_day IS NULL
         AND (s.start_utc AT TIME ZONE tz.zone)::date BETWEEN r.start_date AND r.end_date
         AND NOT EXISTS(SELECT 1 FROM jsonb_array_elements(r.excluded_dates_breakdown) ex(value)
          WHERE ex.value->>'date'=(s.start_utc AT TIME ZONE tz.zone)::date::text)),
   'captureRequiresIntervals',NOT EXISTS(
      SELECT 1 FROM public.leave_request_intervals i
      JOIN public.leave_requests r ON r.id=i.request_id AND r.tenant_id=i.tenant_id
      WHERE i.tenant_id=p_org AND i.shift_id=s.id
        AND i.employee_id=s.employee_id AND r.status='APPROVED'),
   'mayCapture',s.end_utc<=now()
     AND EXISTS(SELECT 1 FROM public.leave_request_intervals i
       JOIN public.leave_requests r ON r.id=i.request_id AND r.tenant_id=i.tenant_id
       WHERE i.tenant_id=p_org AND i.shift_id=s.id
         AND i.employee_id=s.employee_id AND r.status='APPROVED')
     AND NOT EXISTS(SELECT 1 FROM public.leave_shift_change_alerts a
       WHERE a.tenant_id=p_org AND a.shift_id=s.id
         AND NOT EXISTS(SELECT 1 FROM public.leave_shift_change_reviews ar
           WHERE ar.tenant_id=a.tenant_id AND ar.alert_id=a.id))
     AND NOT EXISTS(SELECT 1 FROM public.tt_work_sessions w
       WHERE w.organization_id=p_org AND w.scheduled_shift_id=s.id
         AND w.employee_id=s.employee_id AND w.clock_in_utc IS NOT NULL
         AND (w.clock_out_utc IS NULL OR w.state::text NOT IN ('COMPLETED','AUTO_CLOSED_ANOMALY')))
  ) AS item
 FROM public.tt_shifts_scheduled s
 JOIN public.tt_employees emp ON emp.organization_id=s.organization_id AND emp.id=s.employee_id
 LEFT JOIN public.tt_branches b ON b.organization_id=emp.organization_id AND b.id=emp.branch_id
 LEFT JOIN public.tt_organization_settings orgs ON orgs.organization_id=emp.organization_id
 CROSS JOIN LATERAL (SELECT COALESCE(emp.timezone,b.timezone,orgs.default_timezone,'UTC') AS zone) tz
 JOIN LATERAL (
   SELECT r.id FROM public.leave_requests r
   WHERE r.tenant_id=p_org AND r.employee_id=s.employee_id AND r.status='APPROVED'
     AND (
      EXISTS(SELECT 1 FROM public.leave_request_intervals i
        WHERE i.tenant_id=p_org AND i.request_id=r.id AND i.shift_id=s.id)
      OR (r.start_day_portion='FULL_DAY' AND r.end_day_portion='FULL_DAY'
        AND r.requested_hours_per_day IS NULL
        AND (s.start_utc AT TIME ZONE tz.zone)::date BETWEEN r.start_date AND r.end_date
        AND NOT EXISTS(SELECT 1 FROM jsonb_array_elements(r.excluded_dates_breakdown) x(value)
          WHERE x.value->>'date'=(s.start_utc AT TIME ZONE tz.zone)::date::text))
     )
   ORDER BY r.created_at DESC,r.id DESC LIMIT 1
 ) lv ON TRUE
 LEFT JOIN LATERAL (
   SELECT rr.id,rr.state,rr.evidence,rr.has_leave_work_collision,rr.has_overlap,
          rr.uncovered_minutes
   FROM public.leave_shift_reconciliation_runs rr
   WHERE rr.tenant_id=p_org AND rr.shift_id=s.id
   ORDER BY rr.capture_sequence DESC LIMIT 1
 ) last_run ON TRUE
 LEFT JOIN LATERAL (
   SELECT q.id,q.state,q.flags FROM public.qa_leave_full_day_reconciliation_runs q
   WHERE q.tenant_id=p_org AND q.shift_id=s.id
   ORDER BY q.created_at DESC,q.id DESC LIMIT 1
 ) full_day_receipt ON TRUE
 LEFT JOIN LATERAL (
   SELECT dec.decision
   FROM public.leave_reconciliation_hr_decisions dec
   WHERE dec.tenant_id=p_org AND dec.reconciliation_id=last_run.id
   ORDER BY dec.created_at DESC LIMIT 1
 ) last_decision ON TRUE
 WHERE s.organization_id=p_org
 ORDER BY s.start_utc DESC,s.id DESC
 LIMIT p_limit
 ) q;
 RETURN pg_catalog.jsonb_build_object('shifts',v_rows,'readOnly',true,
   'requiresRealAttendanceEvidence',true,'noPayroll',true,'asOf',now());
END $function$

-- qa_leave_shift_return_for_correction(uuid,uuid,uuid,text,uuid)
CREATE OR REPLACE FUNCTION public.qa_leave_shift_return_for_correction(p_org uuid, p_actor uuid, p_reconciliation uuid, p_reason text, p_idempotency uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
BEGIN
 IF p_org IS NULL OR p_actor IS NULL OR p_reconciliation IS NULL OR p_idempotency IS NULL
  OR p_reason IS NULL OR length(btrim(p_reason)) NOT BETWEEN 6 AND 1000
 THEN RAISE EXCEPTION 'INVALID_QA_RECONCILIATION_RETURN'; END IF;
 IF NOT EXISTS(
   SELECT 1 FROM public.organizations org
   JOIN public.organization_memberships m ON m.organization_id=org.id
   JOIN public.profiles profile ON profile.id=m.user_id
   WHERE org.id=p_org AND org.active AND m.user_id=p_actor AND m.active
     AND m.role IN ('owner','admin')
     AND profile.status::text='active' AND profile.deleted_at IS NULL
 ) OR NOT COALESCE(codezero_private.company_member_access_allowed(p_org,p_actor),false)
 THEN RAISE EXCEPTION 'FORBIDDEN'; END IF;
 -- The underlying engine creates payroll handoff drafts for VALIDATE_EVIDENCE.
 -- QA exposes RETURN_FOR_CORRECTION only: no payroll, no ledger changes.
 RETURN public.leave_review_reconciliation(p_org,p_reconciliation,p_actor,
   'RETURN_FOR_CORRECTION',btrim(p_reason),p_idempotency);
END $function$

