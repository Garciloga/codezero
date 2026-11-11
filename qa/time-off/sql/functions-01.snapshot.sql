-- SNAPSHOT ONLY - NOT A PRODUCTION MIGRATION
-- Exported from isolated Supabase QA (2026-11-05)
-- Requires core PR #584; verify dependencies and reauthor reviewed migrations.
-- Functions alphabetized for review, NOT for migration execution.

-- qa_leave_admin_set_rest_day(uuid,uuid,uuid,date,text,text,uuid)
CREATE OR REPLACE FUNCTION public.qa_leave_admin_set_rest_day(p_org uuid, p_actor uuid, p_employee uuid, p_day date, p_action text, p_reason text, p_idempotency uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
DECLARE
 old_ev record; new_ev bigint; a text;
 v_count integer; v_zone text;
BEGIN
 a:=CASE p_action WHEN 'CONFIRM' THEN 'REST_CONFIRMED'
       WHEN 'REVOKE' THEN 'REST_REVOKED' ELSE NULL END;
 IF p_org IS NULL OR p_actor IS NULL OR p_employee IS NULL OR p_day IS NULL
   OR p_idempotency IS NULL OR a IS NULL
   OR p_reason IS NULL OR char_length(btrim(p_reason)) NOT BETWEEN 12 AND 240
   OR p_day<current_date OR p_day>current_date+180
 THEN RAISE EXCEPTION 'INVALID_REST_DAY_EVENT'; END IF;
 IF NOT EXISTS(
    SELECT 1 FROM public.organizations o
    JOIN public.organization_memberships m ON m.organization_id=o.id
    JOIN public.profiles p ON p.id=m.user_id
    WHERE o.id=p_org AND o.active AND m.user_id=p_actor AND m.active
      AND m.role IN ('owner','admin')
      AND p.status::text='active' AND p.deleted_at IS NULL
 ) OR NOT COALESCE(codezero_private.company_member_access_allowed(p_org,p_actor),false)
 THEN RAISE EXCEPTION 'FORBIDDEN'; END IF;

 SELECT count(*),max(coalesce(e.timezone,b.timezone,settings.default_timezone))
 INTO v_count,v_zone
 FROM public.tt_employees e
 LEFT JOIN public.tt_branches b ON b.id=e.branch_id AND b.organization_id=e.organization_id
 LEFT JOIN public.tt_organization_settings settings ON settings.organization_id=e.organization_id
 WHERE e.id=p_employee AND e.organization_id=p_org AND e.active
   AND e.user_id IS DISTINCT FROM p_actor;
 IF v_count<>1 OR v_zone IS NULL THEN RAISE EXCEPTION 'EMPLOYEE_NOT_ELIGIBLE'; END IF;

 PERFORM pg_advisory_xact_lock(hashtextextended('qa-rest:'||p_org::text||p_employee::text||p_day::text,0));
 SELECT id,day,employee_id,event_type,actor_id,reason INTO old_ev
 FROM public.qa_leave_calendar_day_events
 WHERE tenant_id=p_org AND idempotency_key=p_idempotency;
 IF FOUND THEN
   IF old_ev.employee_id<>p_employee OR old_ev.day<>p_day
      OR old_ev.event_type<>a OR old_ev.actor_id<>p_actor OR old_ev.reason<>btrim(p_reason)
   THEN RAISE EXCEPTION 'IDEMPOTENCY_KEY_REUSED'; END IF;
   RETURN jsonb_build_object('eventId',old_ev.id,'state',old_ev.event_type,'replayed',true);
 END IF;

 IF a='REST_CONFIRMED' AND EXISTS(
   SELECT 1 FROM public.tt_shifts_scheduled s
   WHERE s.organization_id=p_org AND s.employee_id=p_employee
     AND (s.start_utc AT TIME ZONE v_zone)::date=p_day
     AND s.status IN ('SCHEDULED','COVERED','ON_LEAVE')
 ) THEN RAISE EXCEPTION 'REST_DAY_HAS_SHIFT'; END IF;
 SELECT id,event_type INTO old_ev FROM public.qa_leave_calendar_day_events
 WHERE tenant_id=p_org AND employee_id=p_employee AND day=p_day
 ORDER BY id DESC LIMIT 1;
 IF old_ev.event_type=a THEN RAISE EXCEPTION 'REST_DAY_STATE_UNCHANGED'; END IF;

 INSERT INTO public.qa_leave_calendar_day_events(
   tenant_id,employee_id,day,event_type,actor_id,idempotency_key,reason
 ) VALUES(p_org,p_employee,p_day,a,p_actor,p_idempotency,btrim(p_reason))
 RETURNING id INTO new_ev;
 RETURN jsonb_build_object('eventId',new_ev,'state',a,'replayed',false);
END $function$

-- qa_leave_approval_decide(uuid,uuid,uuid,text,text,uuid)
CREATE OR REPLACE FUNCTION public.qa_leave_approval_decide(p_org uuid, p_request uuid, p_actor uuid, p_action text, p_reason text, p_idempotency uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
BEGIN
 IF p_org IS NULL OR p_request IS NULL OR p_actor IS NULL OR p_idempotency IS NULL
    OR p_action IS NULL OR p_action NOT IN ('APPROVE','REJECT')
    OR p_reason IS NULL OR length(p_reason) > 1000
    OR (p_action='REJECT' AND length(trim(p_reason)) < 3)
 THEN RAISE EXCEPTION 'INVALID_LEAVE_DECISION'; END IF;

 IF NOT EXISTS (
    SELECT 1 FROM public.organization_memberships m
    JOIN public.organizations o ON o.id=m.organization_id
    JOIN public.profiles p ON p.id=m.user_id
    WHERE m.organization_id=p_org AND m.user_id=p_actor
      AND m.active AND m.role IN ('owner','admin','manager','supervisor')
      AND o.active AND p.status::text='active' AND p.deleted_at IS NULL
 ) OR NOT COALESCE(codezero_private.company_member_access_allowed(p_org,p_actor),false)
 THEN RAISE EXCEPTION 'FORBIDDEN'; END IF;

 -- The existing engine rechecks current stage, assigned direct manager,
 -- active membership, self-approval, workflow status and idempotency
 -- under row/advisory locks before writing approval + ledger effects.
 RETURN public.leave_advance_approval(
   p_org,p_request,p_actor,p_action,
   CASE WHEN p_action='REJECT' THEN trim(p_reason) ELSE NULL END,
   p_idempotency
 );
END $function$

-- qa_leave_approval_inbox(uuid,uuid,integer,timestamp with time zone,uuid)
CREATE OR REPLACE FUNCTION public.qa_leave_approval_inbox(p_org uuid, p_actor uuid, p_limit integer DEFAULT 30, p_before_created timestamp with time zone DEFAULT NULL::timestamp with time zone, p_before_id uuid DEFAULT NULL::uuid)
 RETURNS TABLE(request_id uuid, step_id uuid, employee_id uuid, employee_name text, policy_name text, start_date date, end_date date, units numeric, stage_number integer, approver_role text, coverage_warning boolean, created_at timestamp with time zone)
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
BEGIN
 IF p_org IS NULL OR p_actor IS NULL
   OR p_limit IS NULL OR p_limit NOT BETWEEN 1 AND 50
   OR (p_before_created IS NULL) <> (p_before_id IS NULL)
 THEN RAISE EXCEPTION 'INVALID_APPROVAL_INBOX_ARGUMENT'; END IF;

 IF NOT EXISTS (
    SELECT 1 FROM public.organizations o
    JOIN public.organization_memberships m ON m.organization_id = o.id
    JOIN public.profiles pr ON pr.id=m.user_id
    WHERE o.id=p_org AND o.active
      AND m.user_id=p_actor AND m.active
      AND m.role IN ('owner','admin','manager','supervisor')
      AND pr.status::text='active' AND pr.deleted_at IS NULL
  ) OR NOT COALESCE(codezero_private.company_member_access_allowed(p_org,p_actor),false)
 THEN RAISE EXCEPTION 'FORBIDDEN'; END IF;

 RETURN QUERY
 SELECT r.id,
        s.id,
        emp.id,
        emp.display_name::text,
        p.name::text,
        r.start_date,
        r.end_date,
        r.net_deductible_units,
        s.stage_number,
        s.approver_role,
        r.team_concurrency_warning_triggered,
        r.created_at
 FROM public.leave_requests r
 JOIN public.leave_approval_steps s
   ON s.tenant_id=r.tenant_id AND s.request_id=r.id
 JOIN public.tt_employees emp
   ON emp.organization_id=r.tenant_id AND emp.id=r.employee_id
 JOIN public.time_off_policies p
   ON p.tenant_id=r.tenant_id AND p.id=r.policy_id
 JOIN public.organization_memberships m
   ON m.organization_id=r.tenant_id AND m.user_id=p_actor
 WHERE r.tenant_id=p_org
   AND r.status='PENDING_APPROVAL'
   AND s.status='PENDING'
   AND m.active
   AND emp.user_id IS DISTINCT FROM p_actor
   AND (
     (s.approver_role='HR_ADMIN' AND m.role IN ('owner','admin'))
     OR
     (s.approver_role='DIRECT_MANAGER'
       AND m.role IN ('owner','admin','manager','supervisor')
       AND codezero_private.leave_can_act_for_manager_step(p_org,s.id,p_actor))
   )
   AND (p_before_created IS NULL OR (r.created_at,r.id)<(p_before_created,p_before_id))
 ORDER BY r.created_at DESC,r.id DESC
 LIMIT p_limit;
END
$function$

-- qa_leave_cancel_safe(uuid,uuid,uuid,text,uuid)
CREATE OR REPLACE FUNCTION public.qa_leave_cancel_safe(p_org uuid, p_actor uuid, p_request uuid, p_reason text, p_idempotency uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
DECLARE
 v_request public.leave_requests%rowtype;
 v_employee_user uuid;v_zone text;v_role text;v_cancel record;
 v_result jsonb;
BEGIN
 IF p_org IS NULL OR p_actor IS NULL OR p_request IS NULL OR p_idempotency IS NULL
  OR p_reason IS NULL OR length(btrim(p_reason)) NOT BETWEEN 6 AND 500
 THEN RAISE EXCEPTION 'INVALID_CANCEL_INPUT'; END IF;
 IF NOT EXISTS(
  SELECT 1 FROM public.organizations o
  JOIN public.organization_memberships m ON m.organization_id=o.id
  JOIN public.profiles pr ON pr.id=m.user_id
  WHERE o.id=p_org AND o.active AND m.user_id=p_actor AND m.active
    AND pr.status::text='active' AND pr.deleted_at IS NULL
 ) OR NOT COALESCE(codezero_private.company_member_access_allowed(p_org,p_actor),false)
 THEN RAISE EXCEPTION 'FORBIDDEN'; END IF;
 SELECT r.* INTO v_request FROM public.leave_requests r
 WHERE r.tenant_id=p_org AND r.id=p_request FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'LEAVE_REQUEST_NOT_FOUND'; END IF;
 SELECT e.user_id,COALESCE(e.timezone,b.timezone,settings.default_timezone)
 INTO v_employee_user,v_zone
 FROM public.tt_employees e
 LEFT JOIN public.tt_branches b ON b.organization_id=e.organization_id AND b.id=e.branch_id
 LEFT JOIN public.tt_organization_settings settings ON settings.organization_id=e.organization_id
 WHERE e.organization_id=p_org AND e.id=v_request.employee_id;
 SELECT role INTO v_role FROM public.organization_memberships m
 WHERE m.organization_id=p_org AND m.user_id=p_actor AND m.active;
 IF v_zone IS NULL OR (p_actor IS DISTINCT FROM v_employee_user
    AND v_role NOT IN ('owner','admin'))
 THEN RAISE EXCEPTION 'CANCELLATION_NOT_AUTHORIZED'; END IF;
 SELECT a.actor_id,a.reason,a.request_id INTO v_cancel
 FROM public.leave_cancellation_actions a
 WHERE a.tenant_id=p_org AND a.idempotency_key=p_idempotency;
 IF FOUND THEN
  IF v_cancel.actor_id<>p_actor OR v_cancel.request_id<>p_request
   OR v_cancel.reason<>btrim(p_reason)
  THEN RAISE EXCEPTION 'IDEMPOTENCY_KEY_REUSED'; END IF;
  RETURN jsonb_build_object('requestId',p_request,'status',v_request.status,
     'replayed',true,'QAOnly',true,'refreshBalance',true);
 END IF;
 IF v_request.status NOT IN ('PENDING_APPROVAL','APPROVED')
  OR v_request.start_date<=(now() AT TIME ZONE v_zone)::date
 THEN RAISE EXCEPTION 'CANNOT_CANCEL_ACTIVE_OR_FINISHED_LEAVE'; END IF;
 -- No changes to historical attendance; cancel only before leave starts and
 -- require attendance evidence to be absent for covered dates.
 IF EXISTS(
  SELECT 1 FROM public.tt_work_sessions w
  WHERE w.organization_id=p_org AND w.employee_id=v_request.employee_id
    AND w.clock_in_utc IS NOT NULL
    AND (w.work_date_local BETWEEN v_request.start_date AND v_request.end_date
     OR (w.clock_in_utc AT TIME ZONE v_zone)::date
      BETWEEN v_request.start_date AND v_request.end_date)
 ) OR EXISTS(
  SELECT 1 FROM public.tt_time_punches_raw pp
  WHERE pp.organization_id=p_org AND pp.employee_id=v_request.employee_id
    AND (pp.recorded_at_utc AT TIME ZONE v_zone)::date
      BETWEEN v_request.start_date AND v_request.end_date
 ) THEN RAISE EXCEPTION 'ATTENDANCE_ALREADY_RECORDED_REQUIRES_REVIEW'; END IF;
 v_result:=public.leave_cancel_request(p_org,p_request,p_actor,btrim(p_reason),p_idempotency);
 RETURN v_result||jsonb_build_object('QAOnly',true,'refreshBalance',true);
END $function$

-- qa_leave_document_retention_report(uuid,uuid)
CREATE OR REPLACE FUNCTION public.qa_leave_document_retention_report(p_org uuid, p_actor uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
DECLARE days int; hold bool; reviewed_at timestamptz; total int; old int;
BEGIN
 IF NOT EXISTS(SELECT 1 FROM public.organizations o
   JOIN public.organization_memberships m ON m.organization_id=o.id
   JOIN public.profiles p ON p.id=m.user_id
   WHERE o.id=p_org AND o.active AND m.active AND m.user_id=p_actor
    AND m.role IN ('owner','admin') AND p.status::text='active' AND p.deleted_at IS NULL)
 OR NOT COALESCE(codezero_private.company_member_access_allowed(p_org,p_actor),false)
 THEN RAISE EXCEPTION 'FORBIDDEN'; END IF;
 SELECT e.retention_days,e.legal_hold,e.created_at INTO days,hold,reviewed_at
 FROM public.qa_leave_document_retention_events e
 WHERE e.tenant_id=p_org ORDER BY e.id DESC LIMIT 1;
 SELECT count(*) INTO total FROM public.qa_leave_document_metadata d WHERE d.tenant_id=p_org;
 IF days IS NOT NULL THEN
   SELECT count(*) INTO old FROM public.qa_leave_document_metadata d
   WHERE d.tenant_id=p_org AND d.created_at<now()-make_interval(days=>days);
 ELSE old:=0;END IF;
 RETURN jsonb_build_object('configured',days IS NOT NULL,
  'retentionDays',days,'legalHold',coalesce(hold,true),
  'lastChanged',reviewed_at,'documents',total,'pastRetentionAge',old,
  'automaticDeletion',false,'purgeAuthorized',false,
  'warning','Plazos legales y obligaciones regulatorias requieren revisión antes de eliminar archivos',
  'QAOnly',true);
END $function$

-- qa_leave_document_retention_set(uuid,uuid,integer,boolean,text,uuid)
CREATE OR REPLACE FUNCTION public.qa_leave_document_retention_set(p_org uuid, p_actor uuid, p_days integer, p_hold boolean, p_reason text, p_key uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
DECLARE previous public.qa_leave_document_retention_events%rowtype; id_new bigint;
BEGIN
 IF p_org IS NULL OR p_actor IS NULL OR p_key IS NULL OR p_hold IS NULL
   OR p_days NOT BETWEEN 30 AND 10950 OR p_reason IS NULL
   OR length(btrim(p_reason)) NOT BETWEEN 20 AND 500
 THEN RAISE EXCEPTION 'INVALID_DOCUMENT_RETENTION_POLICY'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.organizations o
  JOIN public.organization_memberships m ON m.organization_id=o.id
  JOIN public.profiles p ON p.id=m.user_id
  WHERE o.id=p_org AND o.active AND m.active AND m.user_id=p_actor AND m.role='owner'
    AND p.status::text='active' AND p.deleted_at IS NULL)
  OR NOT COALESCE(codezero_private.company_member_access_allowed(p_org,p_actor),false)
 THEN RAISE EXCEPTION 'OWNER_REQUIRED'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('retention:'||p_org::text,0));
 SELECT * INTO previous FROM public.qa_leave_document_retention_events
 WHERE tenant_id=p_org AND idempotency_key=p_key;
 IF FOUND THEN
  IF previous.actor_id<>p_actor OR previous.retention_days<>p_days
   OR previous.legal_hold IS DISTINCT FROM p_hold OR previous.reason<>btrim(p_reason)
  THEN RAISE EXCEPTION 'IDEMPOTENCY_KEY_REUSED'; END IF;
  RETURN jsonb_build_object('eventId',previous.id,'replayed',true,'QAOnly',true);
 END IF;
 INSERT INTO public.qa_leave_document_retention_events(
  tenant_id,actor_id,retention_days,legal_hold,reason,idempotency_key)
 VALUES(p_org,p_actor,p_days,p_hold,btrim(p_reason),p_key)
 RETURNING id INTO id_new;
 RETURN jsonb_build_object('eventId',id_new,'days',p_days,'legalHold',p_hold,
  'automaticDeletion',false,'replayed',false,'QAOnly',true);
END $function$

-- qa_leave_document_scan_state(uuid,uuid)
CREATE OR REPLACE FUNCTION public.qa_leave_document_scan_state(p_org uuid, p_document uuid)
 RETURNS text
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
 SELECT coalesce((
  SELECT CASE WHEN s.scanned_sha256=d.sha256_hex THEN s.scan_state
             ELSE 'UNSCANNABLE' END
  FROM public.qa_leave_document_security_scans s
  JOIN public.qa_leave_document_metadata d ON d.id=s.document_id
   AND d.tenant_id=s.tenant_id
  WHERE s.tenant_id=p_org AND s.document_id=p_document
 ),'PENDING_SCAN');
$function$

-- qa_leave_employee_calendar_preview(uuid,uuid,uuid,date,date)
CREATE OR REPLACE FUNCTION public.qa_leave_employee_calendar_preview(p_org uuid, p_actor uuid, p_policy uuid, p_start date, p_end date)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
DECLARE
 e_id uuid;e_zone text;e_region text;emp_count int;
 cfg jsonb;category text;unit text;freq text;
 v_today date;d date;shift_count int;shift_state text;
 calendar_count int;calendar_id uuid;
 active_rest text;v_excluded jsonb:='[]'::jsonb;
 v_units int:=0;v_calendar_days int;v_shift_days int:=0;
 v_exclude_holiday boolean;v_exclude_rest boolean;v_calendar_mode boolean;
 v_is_holiday boolean;v_coverage jsonb:='[]'::jsonb;
BEGIN
 IF p_org IS NULL OR p_actor IS NULL OR p_policy IS NULL OR p_start IS NULL OR p_end IS NULL
    OR p_end<p_start OR p_end-p_start>29 THEN
    RAISE EXCEPTION 'INVALID_CALENDAR_PREVIEW_REQUEST';
 END IF;
 IF NOT EXISTS(
    SELECT 1 FROM public.organizations o
    JOIN public.organization_memberships m ON m.organization_id=o.id
    JOIN public.profiles p ON p.id=m.user_id
    WHERE o.id=p_org AND o.active AND m.user_id=p_actor AND m.active
      AND p.status::text='active' AND p.deleted_at IS NULL
 ) OR NOT coalesce(codezero_private.company_member_access_allowed(p_org,p_actor),false)
 THEN RAISE EXCEPTION 'FORBIDDEN'; END IF;
 SELECT count(*),(array_agg(e.id))[1],
    (array_agg(coalesce(e.timezone,b.timezone,orgs.default_timezone)))[1],
    (array_agg(b.region_code))[1]
 INTO emp_count,e_id,e_zone,e_region
 FROM public.tt_employees e
 LEFT JOIN public.tt_branches b ON b.id=e.branch_id AND b.organization_id=e.organization_id
 LEFT JOIN public.tt_organization_settings orgs ON orgs.organization_id=e.organization_id
 WHERE e.organization_id=p_org AND e.user_id=p_actor AND e.active
    AND (e.terminated_on IS NULL OR e.terminated_on>=p_end);
 IF emp_count<>1 OR e_zone IS NULL THEN RAISE EXCEPTION 'EMPLOYEE_NOT_CONFIGURED'; END IF;
 v_today:=(now() at time zone e_zone)::date;
 IF p_start<=v_today OR p_end>v_today+90 THEN RAISE EXCEPTION 'DATE_OUTSIDE_QA_WINDOW'; END IF;
 SELECT p.policy_config,p.category::text,
  coalesce(p.policy_config#>>'{unit_settings,tracking_unit}','DAYS'),
  p.policy_config#>>'{accrual_and_tenure,frequency}'
 INTO cfg,category,unit,freq
 FROM public.time_off_policies p
 WHERE p.tenant_id=p_org AND p.id=p_policy AND p.is_active
  AND EXISTS(
   SELECT 1 FROM public.employee_time_off_policy_assignments a
   WHERE a.tenant_id=p_org AND a.employee_id=e_id AND a.policy_id=p_policy
    AND a.effective_from<=p_start AND (a.effective_to IS NULL OR a.effective_to>=p_end)
  );
 IF NOT FOUND THEN RAISE EXCEPTION 'POLICY_NOT_ASSIGNED'; END IF;
 v_calendar_days:=p_end-p_start+1;
 IF v_calendar_days<2 THEN RAISE EXCEPTION 'RANGE_REQUIRES_TWO_DAYS'; END IF;
 v_exclude_holiday:=coalesce((cfg#>>'{unit_settings,exclude_public_holidays}')::boolean,false);
 v_exclude_rest:=coalesce((cfg#>>'{unit_settings,exclude_weekly_rest_days}')::boolean,false);
 v_calendar_mode:=coalesce((cfg#>>'{unit_settings,count_calendar_days_instead_of_workdays}')::boolean,false);
 IF category NOT IN ('VACATION_STATUTORY','PERSONAL_PTO','COMP_TIME_USED','UNPAID_LEAVE')
   OR unit<>'DAYS' OR v_calendar_mode OR NOT v_exclude_rest
   OR coalesce((cfg#>>'{request_constraints,require_attachment}')::boolean,false)
   OR (coalesce((cfg#>>'{request_constraints,require_attachment_after_consecutive_days}')::integer,0)>0
    AND v_calendar_days>coalesce((cfg#>>'{request_constraints,require_attachment_after_consecutive_days}')::integer,0))
 THEN
   RETURN jsonb_build_object('ready',false,'reason','ADVANCED_POLICY_REQUIRES_REVIEW',
      'employeeId',e_id,'calendarDays',v_calendar_days,'QAOnly',true);
 END IF;

 IF v_exclude_holiday THEN
   IF e_region IS NULL THEN RETURN jsonb_build_object('ready',false,
     'reason','HOLIDAY_REGION_REQUIRED','employeeId',e_id,'QAOnly',true); END IF;
   SELECT count(*),(array_agg(c.id))[1] INTO calendar_count,calendar_id
   FROM public.tt_holiday_calendars c
   WHERE c.organization_id=p_org AND c.region_code=e_region;
   IF calendar_count<>1 THEN RETURN jsonb_build_object('ready',false,
     'reason','UNAMBIGUOUS_HOLIDAY_CALENDAR_REQUIRED','employeeId',e_id,'QAOnly',true); END IF;
 END IF;

 FOR d IN SELECT x::date FROM generate_series(p_start::timestamp,p_end::timestamp,
    interval '1 day') x ORDER BY 1 LOOP
    SELECT count(*),(array_agg(s.status))[1] INTO shift_count,shift_state
    FROM public.tt_shifts_scheduled s
    WHERE s.organization_id=p_org AND s.employee_id=e_id
       AND (s.start_utc AT TIME ZONE e_zone)::date=d;
    v_is_holiday:=false;
    IF v_exclude_holiday THEN
       SELECT EXISTS(SELECT 1 FROM public.tt_holidays h
         WHERE h.calendar_id=calendar_id AND h.holiday_date=d) INTO v_is_holiday;
    END IF;
    IF v_is_holiday THEN
       IF shift_count>0 THEN
          RETURN jsonb_build_object('ready',false,'reason','HOLIDAY_SHIFT_CONFLICT',
            'date',d,'employeeId',e_id,'QAOnly',true);
       END IF;
       v_excluded:=v_excluded || jsonb_build_array(
          jsonb_build_object('date',d::text,'reason','PUBLIC_HOLIDAY'));
       v_coverage:=v_coverage || jsonb_build_array(
          jsonb_build_object('date',d::text,'classification','PUBLIC_HOLIDAY'));
       CONTINUE;
    END IF;
    SELECT ev.event_type INTO active_rest FROM public.qa_leave_calendar_day_events ev
     WHERE ev.tenant_id=p_org AND ev.employee_id=e_id AND ev.day=d
     ORDER BY ev.id DESC LIMIT 1;
    IF shift_count BETWEEN 1 AND 3
       AND NOT EXISTS(
          SELECT 1 FROM public.tt_shifts_scheduled bad
          WHERE bad.organization_id=p_org AND bad.employee_id=e_id
            AND (bad.start_utc AT TIME ZONE e_zone)::date=d
            AND (bad.status<>'SCHEDULED'
              OR bad.end_utc<=bad.start_utc
              OR EXTRACT(EPOCH FROM bad.end_utc-bad.start_utc)>86400
              OR EXTRACT(EPOCH FROM bad.end_utc-bad.start_utc)/60<=bad.expected_break_minutes)
       )
       AND NOT EXISTS(
          SELECT 1 FROM public.tt_shifts_scheduled a
          JOIN public.tt_shifts_scheduled b
            ON b.organization_id=a.organization_id AND b.employee_id=a.employee_id
           AND b.id>a.id AND b.start_utc<a.end_utc AND a.start_utc<b.end_utc
          WHERE a.organization_id=p_org AND a.employee_id=e_id
            AND (a.start_utc AT TIME ZONE e_zone)::date=d
            AND (b.start_utc AT TIME ZONE e_zone)::date=d
       )
       AND (
        SELECT coalesce(sum(
          EXTRACT(EPOCH FROM s.end_utc-s.start_utc)/60-s.expected_break_minutes
        ),0)
        FROM public.tt_shifts_scheduled s
        WHERE s.organization_id=p_org AND s.employee_id=e_id
          AND (s.start_utc AT TIME ZONE e_zone)::date=d
       ) BETWEEN 60 AND 960
    THEN
       IF active_rest='REST_CONFIRMED' THEN
          RETURN jsonb_build_object('ready',false,'reason','REST_SHIFT_CONFLICT',
             'date',d,'employeeId',e_id,'QAOnly',true);
       END IF;
       v_units:=v_units+1;v_shift_days:=v_shift_days+1;
       v_coverage:=v_coverage || jsonb_build_array(
          jsonb_build_object('date',d::text,
             'classification',CASE WHEN shift_count>1 THEN 'SPLIT_OR_ROTATING_WORKDAY'
               ELSE 'SCHEDULED_WORKDAY' END,
             'shiftCount',shift_count,
             'scheduledNetMinutes',(
              SELECT sum((EXTRACT(EPOCH FROM s.end_utc-s.start_utc)/60-
               s.expected_break_minutes))::int
              FROM public.tt_shifts_scheduled s
              WHERE s.organization_id=p_org AND s.employee_id=e_id
                AND (s.start_utc AT TIME ZONE e_zone)::date=d)
          ));
    ELSIF shift_count=0 AND active_rest='REST_CONFIRMED' THEN
       v_excluded:=v_excluded || jsonb_build_array(
          jsonb_build_object('date',d::text,'reason','CERTIFIED_WEEKLY_REST'));
       v_coverage:=v_coverage || jsonb_build_array(
          jsonb_build_object('date',d::text,'classification','CERTIFIED_WEEKLY_REST'));
    ELSE
       RETURN jsonb_build_object('ready',false,'reason',
           CASE WHEN shift_count>3 THEN 'TOO_MANY_SHIFTS_FOR_DAY'
                WHEN shift_count>=1 THEN 'NONELIGIBLE_OVERLAPPING_OR_OVERSIZED_SHIFTS'
                ELSE 'UNVERIFIED_REST_OR_MISSING_SHIFT' END,
          'date',d,'employeeId',e_id,'QAOnly',true);
    END IF;
 END LOOP;
 IF v_units=0 THEN
   RETURN jsonb_build_object('ready',false,'reason','NO_DEDUCTIBLE_WORKDAYS',
      'employeeId',e_id,'excludedDates',v_excluded,'QAOnly',true);
 END IF;

 IF EXISTS(
  SELECT 1 FROM public.leave_requests r
  WHERE r.tenant_id=p_org AND r.employee_id=e_id
    AND r.status IN ('PENDING_APPROVAL','APPROVED')
    AND r.start_date<=p_end AND r.end_date>=p_start
 ) THEN RETURN jsonb_build_object('ready',false,'reason','EXISTING_LEAVE_OVERLAP',
   'employeeId',e_id,'QAOnly',true); END IF;
 RETURN jsonb_build_object('ready',true,'employeeId',e_id,
   'policyId',p_policy,'startDate',p_start,'endDate',p_end,
   'calendarDays',v_calendar_days,'scheduledDays',v_shift_days,
   'deductibleUnits',v_units,'trackingUnit','DAYS',
   'excludedDates',v_excluded,'coverage',v_coverage,'QAOnly',true,
   'note','Previsualizacion; la aprobación puede requerir otras validaciones');
END $function$

-- qa_leave_employee_create_one_day(uuid,uuid,uuid,date,text,uuid)
CREATE OR REPLACE FUNCTION public.qa_leave_employee_create_one_day(p_org uuid, p_actor uuid, p_policy uuid, p_day date, p_reason text, p_idempotency uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
DECLARE
 v_emp uuid;v_count integer;v_zone text;v_region text;v_cfg jsonb;
 v_cat text;v_freq text;v_unit text;v_start timestamptz;v_end timestamptz;
 v_break integer;v_net numeric(12,4);v_remain numeric(12,4);v_part numeric(12,4);
 v_allocations jsonb:='[]'::jsonb;v_id uuid;v_existing public.leave_requests%rowtype;
 v_lot record;v_holiday_calendar_count integer;v_shift_count integer;
 v_reason text:=nullif(btrim(p_reason),'');v_today date;
BEGIN
 IF p_org IS NULL OR p_actor IS NULL OR p_policy IS NULL OR p_day IS NULL
   OR p_idempotency IS NULL OR p_reason IS NULL OR length(p_reason)>500
 THEN RAISE EXCEPTION 'INVALID_LEAVE_REQUEST_INPUT'; END IF;
 IF NOT EXISTS (
   SELECT 1 FROM public.organizations o
   JOIN public.organization_memberships m ON m.organization_id=o.id
   JOIN public.profiles p ON p.id=m.user_id
   WHERE o.id=p_org AND o.active AND m.user_id=p_actor AND m.active
     AND p.status::text='active' AND p.deleted_at IS NULL
 ) OR NOT coalesce(codezero_private.company_member_access_allowed(p_org,p_actor),false)
 THEN RAISE EXCEPTION 'FORBIDDEN'; END IF;

 SELECT count(*),(array_agg(e.id))[1],max(coalesce(e.timezone,b.timezone,o.default_timezone)),
        max(b.region_code)
 INTO v_count,v_emp,v_zone,v_region
 FROM public.tt_employees e
 LEFT JOIN public.tt_branches b ON b.organization_id=e.organization_id AND b.id=e.branch_id
 LEFT JOIN public.tt_organization_settings o ON o.organization_id=e.organization_id
 WHERE e.organization_id=p_org AND e.user_id=p_actor AND e.active
   AND (e.terminated_on IS NULL OR e.terminated_on>=current_date);
 IF v_count<>1 OR v_zone IS NULL THEN
   RAISE EXCEPTION 'EMPLOYEE_OR_TIMEZONE_MISSING'; END IF;
 v_today:=(now() at time zone v_zone)::date;
 IF p_day<=v_today OR p_day>v_today+90 THEN RAISE EXCEPTION 'DATE_OUTSIDE_QA_WINDOW'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(p_org::text||v_emp::text,0));

 SELECT r.* INTO v_existing FROM public.leave_request_commands c
 JOIN public.leave_requests r ON r.id=c.request_id AND r.tenant_id=c.tenant_id
 WHERE c.tenant_id=p_org AND c.idempotency_key=p_idempotency;
 IF FOUND THEN
   IF v_existing.employee_id<>v_emp OR v_existing.policy_id<>p_policy
     OR v_existing.start_date<>p_day OR v_existing.end_date<>p_day
     OR v_existing.employee_reason IS DISTINCT FROM v_reason
   THEN RAISE EXCEPTION 'IDEMPOTENCY_KEY_REUSED'; END IF;
   RETURN jsonb_build_object('requestId',v_existing.id,
      'status',v_existing.status,'replayed',true);
 END IF;

 SELECT p.policy_config,p.category::text,
   p.policy_config#>>'{accrual_and_tenure,frequency}',
   coalesce(p.policy_config#>>'{unit_settings,tracking_unit}','DAYS')
 INTO v_cfg,v_cat,v_freq,v_unit
 FROM public.time_off_policies p
 WHERE p.tenant_id=p_org AND p.id=p_policy AND p.is_active
   AND EXISTS (
     SELECT 1 FROM public.employee_time_off_policy_assignments a
     WHERE a.tenant_id=p_org AND a.employee_id=v_emp AND a.policy_id=p_policy
       AND a.effective_from<=p_day AND (a.effective_to IS NULL OR a.effective_to>=p_day)
   );
 IF NOT FOUND THEN RAISE EXCEPTION 'POLICY_NOT_ASSIGNED_OR_INACTIVE'; END IF;
 IF v_cat NOT IN ('VACATION_STATUTORY','PERSONAL_PTO','COMP_TIME_USED','UNPAID_LEAVE')
    OR v_unit NOT IN ('DAYS','HOURS')
    OR coalesce((v_cfg#>>'{request_constraints,require_attachment}')::boolean,false)
 THEN RAISE EXCEPTION 'POLICY_REQUIRES_ADVANCED_REQUEST_FLOW'; END IF;

 -- A scheduled shift is mandatory: never guess a weekly rest day or workday.
 SELECT count(*),max(s.start_utc),max(s.end_utc),max(s.expected_break_minutes)
 INTO v_shift_count,v_start,v_end,v_break
 FROM public.tt_shifts_scheduled s
 WHERE s.organization_id=p_org AND s.employee_id=v_emp
   AND s.status='SCHEDULED'
   AND (s.start_utc AT TIME ZONE v_zone)::date=p_day;
 IF v_shift_count<>1 OR v_end<=v_start OR v_break<0 THEN
   RAISE EXCEPTION 'EXACTLY_ONE_SCHEDULED_SHIFT_REQUIRED'; END IF;
 IF coalesce((v_cfg#>>'{unit_settings,exclude_public_holidays}')::boolean,false)
 THEN
   IF v_region IS NULL THEN RAISE EXCEPTION 'EMPLOYEE_HOLIDAY_REGION_REQUIRED'; END IF;
   SELECT count(*) INTO v_holiday_calendar_count
     FROM public.tt_holiday_calendars h
     WHERE h.organization_id=p_org AND h.region_code=v_region;
   IF v_holiday_calendar_count<>1 THEN
     RAISE EXCEPTION 'UNAMBIGUOUS_HOLIDAY_CALENDAR_REQUIRED'; END IF;
   IF EXISTS(
     SELECT 1 FROM public.tt_holidays h
     JOIN public.tt_holiday_calendars c ON c.id=h.calendar_id
     WHERE c.organization_id=p_org AND c.region_code=v_region
       AND h.holiday_date=p_day
   ) THEN RAISE EXCEPTION 'HOLIDAY_EXCLUDED_FROM_LEAVE'; END IF;
 END IF;

 IF v_unit='DAYS' THEN v_net:=1;
 ELSE
   v_net:=round((extract(epoch from (v_end-v_start))/60-v_break)::numeric/60,4);
   IF v_net<=0 OR v_net>24 THEN
     RAISE EXCEPTION 'INVALID_SHIFT_HOURS'; END IF;
 END IF;

 IF v_cat NOT IN ('UNPAID_LEAVE') AND v_freq IS DISTINCT FROM 'NONE_UNLIMITED' THEN
   v_remain:=v_net;
   FOR v_lot IN
     SELECT b.id,coalesce(v.available_units,0) AS available
     FROM public.employee_accrual_buckets b
     JOIN public.leave_bucket_balances v ON v.bucket_id=b.id
     WHERE b.tenant_id=p_org AND b.employee_id=v_emp AND b.policy_id=p_policy
       AND NOT b.is_closed AND b.cycle_label<>'__SYSTEM_CLEARING__'
       AND b.effective_from<=v_today
       AND (b.expires_at IS NULL OR b.expires_at>=p_day)
       AND v.available_units>0
     ORDER BY b.expires_at NULLS LAST,b.effective_from,b.id
     FOR UPDATE OF b
   LOOP
     v_part:=least(v_remain,v_lot.available);
     v_allocations:=v_allocations || jsonb_build_array(
       jsonb_build_object('bucketId',v_lot.id,'units',v_part));
     v_remain:=v_remain-v_part;
     EXIT WHEN v_remain<=0;
   END LOOP;
   IF v_remain>0 THEN RAISE EXCEPTION 'INSUFFICIENT_LEAVE_BALANCE'; END IF;
 END IF;

 v_id:=public.leave_submit_request(
   p_org,v_emp,p_policy,p_actor,p_day,p_day,
   'FULL_DAY'::public.day_portion_type,'FULL_DAY'::public.day_portion_type,
   NULL::numeric,1,v_net,'[]'::jsonb,v_reason,
   NULL::text,NULL::text,NULL::uuid,v_allocations,p_idempotency
 );
 RETURN jsonb_build_object('requestId',v_id,'status','PENDING_APPROVAL',
   'units',v_net,'trackingUnit',v_unit,'replayed',false,'QAOnly',true);
END $function$

-- qa_leave_employee_create_partial(uuid,uuid,uuid,date,text,numeric,text,uuid)
CREATE OR REPLACE FUNCTION public.qa_leave_employee_create_partial(p_org uuid, p_actor uuid, p_policy uuid, p_day date, p_mode text, p_hours numeric, p_reason text, p_idempotency uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
DECLARE
 e_id uuid; e_zone text; e_region text; emp_count int;
 cfg jsonb; cat text; freq text; units text; cal_id uuid; cal_count int;
 shift_id uuid; shift_start timestamptz; shift_end timestamptz; shift_count int;
 shift_mins int; take_mins int; begin_at timestamptz; end_at timestamptz;
 leave_portion public.day_portion_type; hours_request numeric;
 amount numeric(12,4); remaining numeric(12,4); taken numeric(12,4);
 lot record; allocations jsonb:='[]'::jsonb; request_id uuid;
 old_request public.leave_requests%rowtype;
 old_interval public.leave_request_intervals%rowtype; reason_clean text;
BEGIN
 IF p_org IS NULL OR p_actor IS NULL OR p_policy IS NULL OR p_day IS NULL
  OR p_mode IS NULL
  OR p_mode NOT IN ('HALF_DAY_AM','HALF_DAY_PM','HOURLY_START','HOURLY_END')
  OR p_reason IS NULL OR length(p_reason)>500 OR p_idempotency IS NULL
 THEN RAISE EXCEPTION 'INVALID_PARTIAL_REQUEST'; END IF;
 reason_clean:=nullif(btrim(p_reason),'');
 IF NOT EXISTS(
   SELECT 1 FROM public.organizations o
   JOIN public.organization_memberships m ON m.organization_id=o.id
   JOIN public.profiles a ON a.id=m.user_id
   WHERE o.id=p_org AND o.active AND m.user_id=p_actor AND m.active
    AND a.status::text='active' AND a.deleted_at IS NULL
 ) OR NOT coalesce(codezero_private.company_member_access_allowed(p_org,p_actor),false)
 THEN RAISE EXCEPTION 'FORBIDDEN'; END IF;

 SELECT count(*),(array_agg(e.id))[1],
  (array_agg(coalesce(e.timezone,b.timezone,o.default_timezone)))[1],
  (array_agg(b.region_code))[1]
 INTO emp_count,e_id,e_zone,e_region
 FROM public.tt_employees e
 LEFT JOIN public.tt_branches b ON b.id=e.branch_id AND b.organization_id=e.organization_id
 LEFT JOIN public.tt_organization_settings o ON o.organization_id=e.organization_id
 WHERE e.organization_id=p_org AND e.user_id=p_actor AND e.active
  AND (e.terminated_on IS NULL OR e.terminated_on>=p_day);
 IF emp_count<>1 OR e_zone IS NULL THEN RAISE EXCEPTION 'EMPLOYEE_NOT_CONFIGURED'; END IF;
 IF p_day<=(now() at time zone e_zone)::date
  OR p_day>(now() at time zone e_zone)::date+90
 THEN RAISE EXCEPTION 'DATE_OUTSIDE_QA_WINDOW'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(p_org::text||e_id::text,0));

 SELECT p.policy_config,p.category::text,
  p.policy_config#>>'{accrual_and_tenure,frequency}',
  coalesce(p.policy_config#>>'{unit_settings,tracking_unit}','DAYS')
 INTO cfg,cat,freq,units
 FROM public.time_off_policies p
 WHERE p.tenant_id=p_org AND p.id=p_policy AND p.is_active
  AND EXISTS(SELECT 1 FROM public.employee_time_off_policy_assignments a
    WHERE a.tenant_id=p_org AND a.employee_id=e_id AND a.policy_id=p_policy
     AND a.effective_from<=p_day AND (a.effective_to IS NULL OR a.effective_to>=p_day));
 IF NOT FOUND THEN RAISE EXCEPTION 'POLICY_NOT_ASSIGNED'; END IF;
 IF cat NOT IN ('VACATION_STATUTORY','PERSONAL_PTO','COMP_TIME_USED','UNPAID_LEAVE')
  OR units NOT IN ('DAYS','HOURS')
  OR coalesce((cfg#>>'{request_constraints,require_attachment}')::boolean,false)
  OR coalesce((cfg#>>'{request_constraints,require_attachment_after_consecutive_days}')::int,0)=1
 THEN RAISE EXCEPTION 'ADVANCED_REQUEST_REQUIRED'; END IF;
 IF p_mode LIKE 'HALF_DAY%' THEN
  IF NOT coalesce((cfg#>>'{unit_settings,allow_half_days}')::boolean,false)
   OR p_hours IS NOT NULL THEN RAISE EXCEPTION 'HALF_DAY_NOT_ALLOWED'; END IF;
 ELSE
  IF NOT coalesce((cfg#>>'{unit_settings,allow_hourly_requests}')::boolean,false)
   OR p_hours IS NULL OR p_hours<0.5 OR p_hours>12
   OR p_hours*60<>round(p_hours*60)
  THEN RAISE EXCEPTION 'HOURLY_NOT_ALLOWED'; END IF;
 END IF;
 IF coalesce((cfg#>>'{unit_settings,exclude_public_holidays}')::boolean,false) THEN
  IF e_region IS NULL THEN RAISE EXCEPTION 'HOLIDAY_REGION_REQUIRED'; END IF;
  SELECT count(*),(array_agg(c.id))[1] INTO cal_count,cal_id
    FROM public.tt_holiday_calendars c
    WHERE c.organization_id=p_org AND c.region_code=e_region;
  IF cal_count<>1 THEN RAISE EXCEPTION 'HOLIDAY_CALENDAR_AMBIGUOUS'; END IF;
  IF EXISTS(SELECT 1 FROM public.tt_holidays h
    WHERE h.calendar_id=cal_id AND h.holiday_date=p_day)
  THEN RAISE EXCEPTION 'HOLIDAY_EXCLUDED'; END IF;
 END IF;

 SELECT count(*),(array_agg(s.id))[1],max(s.start_utc),max(s.end_utc)
 INTO shift_count,shift_id,shift_start,shift_end
 FROM public.tt_shifts_scheduled s
 WHERE s.organization_id=p_org AND s.employee_id=e_id
   AND s.status='SCHEDULED' AND s.expected_break_minutes=0
   AND (s.start_utc at time zone e_zone)::date=p_day;
 IF shift_count<>1 OR shift_end<=shift_start OR
   extract(epoch from shift_end-shift_start)<3600 OR
   extract(epoch from shift_end-shift_start)>86400 OR
   mod(extract(epoch from shift_end-shift_start)::numeric,60)<>0
 THEN RAISE EXCEPTION 'SINGLE_UNBROKEN_SHIFT_REQUIRED'; END IF;
 shift_mins:=(extract(epoch from shift_end-shift_start)/60)::int;
 IF p_mode LIKE 'HALF_DAY%' THEN
  IF mod(shift_mins,2)<>0 THEN RAISE EXCEPTION 'ODD_HALF_SHIFT'; END IF;
  take_mins:=shift_mins/2;
  leave_portion:=p_mode::public.day_portion_type;
  hours_request:=NULL;
 ELSE
  take_mins:=(p_hours*60)::int;
  IF take_mins>=shift_mins THEN RAISE EXCEPTION 'NOT_PARTIAL'; END IF;
  leave_portion:='HOURLY'::public.day_portion_type;
  hours_request:=p_hours;
 END IF;
 IF p_mode IN ('HALF_DAY_AM','HOURLY_START') THEN
   begin_at:=shift_start;
   end_at:=shift_start+make_interval(mins=>take_mins);
 ELSE
   end_at:=shift_end;
   begin_at:=shift_end-make_interval(mins=>take_mins);
 END IF;
 IF units='HOURS' THEN
   amount:=round(take_mins::numeric/60,4);
 ELSE
   amount:=round(take_mins::numeric/shift_mins,4);
 END IF;
 IF amount<=0 OR (units='DAYS' AND amount>=1)
   OR (units='HOURS' AND amount>=shift_mins::numeric/60)
 THEN RAISE EXCEPTION 'PARTIAL_UNITS_INVALID'; END IF;

 SELECT r.* INTO old_request FROM public.leave_request_commands c
 JOIN public.leave_requests r ON r.tenant_id=c.tenant_id AND r.id=c.request_id
 WHERE c.tenant_id=p_org AND c.idempotency_key=p_idempotency;
 IF FOUND THEN
  SELECT i.* INTO old_interval FROM public.leave_request_intervals i
   WHERE i.tenant_id=p_org AND i.request_id=old_request.id;
  IF old_request.employee_id<>e_id OR old_request.policy_id<>p_policy
   OR old_request.start_date<>p_day OR old_request.end_date<>p_day
   OR old_request.employee_reason IS DISTINCT FROM reason_clean
   OR old_request.net_deductible_units IS DISTINCT FROM amount
   OR old_request.start_day_portion IS DISTINCT FROM leave_portion
   OR old_request.end_day_portion IS DISTINCT FROM leave_portion
   OR old_interval.start_utc IS DISTINCT FROM begin_at
   OR old_interval.end_utc IS DISTINCT FROM end_at
   OR old_interval.shift_id IS DISTINCT FROM shift_id
  THEN RAISE EXCEPTION 'IDEMPOTENCY_KEY_REUSED'; END IF;
  RETURN jsonb_build_object('requestId',old_request.id,
    'status',old_request.status,'replayed',true,'QAOnly',true);
 END IF;

 IF cat<>'UNPAID_LEAVE' AND freq IS DISTINCT FROM 'NONE_UNLIMITED' THEN
   remaining:=amount;
   FOR lot IN
    SELECT b.id,v.available_units
    FROM public.employee_accrual_buckets b
    JOIN public.leave_bucket_balances v ON v.bucket_id=b.id
    WHERE b.tenant_id=p_org AND b.employee_id=e_id AND b.policy_id=p_policy
      AND NOT b.is_closed AND b.cycle_label<>'__SYSTEM_CLEARING__'
      AND b.effective_from<=(now() at time zone e_zone)::date
      AND (b.expires_at IS NULL OR b.expires_at>=p_day)
      AND v.available_units>0
    ORDER BY b.expires_at NULLS LAST,b.effective_from,b.id FOR UPDATE OF b
   LOOP
     taken:=least(remaining,lot.available_units);
     allocations:=allocations || jsonb_build_array(
       jsonb_build_object('bucketId',lot.id,'units',taken));
     remaining:=remaining-taken;
     EXIT WHEN remaining<=0;
   END LOOP;
   IF remaining>0 THEN RAISE EXCEPTION 'INSUFFICIENT_BALANCE'; END IF;
 END IF;
 request_id:=public.leave_submit_partial_request(
  p_org,e_id,p_policy,p_actor,p_day,leave_portion,hours_request,
  amount,reason_clean,NULL::text,NULL::text,NULL::uuid,
  allocations,p_idempotency,shift_id,begin_at,end_at
 );
 RETURN jsonb_build_object('requestId',request_id,'status','PENDING_APPROVAL',
  'units',amount,'trackingUnit',units,'fromUtc',begin_at,'toUtc',end_at,
  'QAOnly',true,'replayed',false);
END;
$function$

-- qa_leave_employee_create_range(uuid,uuid,uuid,date,date,text,uuid)
CREATE OR REPLACE FUNCTION public.qa_leave_employee_create_range(p_org uuid, p_actor uuid, p_policy uuid, p_start date, p_end date, p_reason text, p_idempotency uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
DECLARE
 v_emp uuid; v_count integer; v_zone text; v_region text;
 v_cfg jsonb; v_cat text; v_freq text; v_unit text;
 v_today date; v_units numeric(12,4); v_remain numeric(12,4);
 v_take numeric(12,4); v_allocations jsonb:='[]'::jsonb;
 v_lot record; v_req uuid; v_existing public.leave_requests%rowtype;
 v_days integer; v_region_cal uuid; v_reason text;
BEGIN
 IF p_org IS NULL OR p_actor IS NULL OR p_policy IS NULL
    OR p_start IS NULL OR p_end IS NULL OR p_reason IS NULL
    OR p_idempotency IS NULL OR length(p_reason)>500
    OR p_start>=p_end OR p_end-p_start>6
 THEN RAISE EXCEPTION 'INVALID_MULTIDAY_REQUEST'; END IF;
 v_reason:=NULLIF(btrim(p_reason),'');
 IF NOT EXISTS(
    SELECT 1 FROM public.organizations o
    JOIN public.organization_memberships m ON m.organization_id=o.id
    JOIN public.profiles p ON p.id=m.user_id
    WHERE o.id=p_org AND o.active AND m.user_id=p_actor AND m.active
      AND p.status::text='active' AND p.deleted_at IS NULL
 ) OR NOT coalesce(codezero_private.company_member_access_allowed(p_org,p_actor),false)
 THEN RAISE EXCEPTION 'FORBIDDEN'; END IF;

 SELECT count(*),(array_agg(e.id))[1],
        (array_agg(coalesce(e.timezone,b.timezone,o.default_timezone)))[1],
        (array_agg(b.region_code))[1]
 INTO v_count,v_emp,v_zone,v_region
 FROM public.tt_employees e
 LEFT JOIN public.tt_branches b ON b.id=e.branch_id AND b.organization_id=e.organization_id
 LEFT JOIN public.tt_organization_settings o ON o.organization_id=e.organization_id
 WHERE e.organization_id=p_org AND e.user_id=p_actor AND e.active
   AND (e.terminated_on IS NULL OR e.terminated_on>=p_end);
 IF v_count<>1 OR v_zone IS NULL THEN RAISE EXCEPTION 'EMPLOYEE_OR_TIMEZONE_MISSING'; END IF;
 v_today:=(now() at time zone v_zone)::date;
 IF p_start<=v_today OR p_end>v_today+90 THEN RAISE EXCEPTION 'DATE_OUTSIDE_QA_WINDOW'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(p_org::text||v_emp::text,0));

 SELECT r.* INTO v_existing FROM public.leave_request_commands c
 JOIN public.leave_requests r ON r.tenant_id=c.tenant_id AND r.id=c.request_id
 WHERE c.tenant_id=p_org AND c.idempotency_key=p_idempotency;
 IF FOUND THEN
   IF v_existing.employee_id<>v_emp OR v_existing.policy_id<>p_policy
     OR v_existing.start_date<>p_start OR v_existing.end_date<>p_end
     OR v_existing.employee_reason IS DISTINCT FROM v_reason
     OR v_existing.start_day_portion<>'FULL_DAY'
     OR v_existing.end_day_portion<>'FULL_DAY'
   THEN RAISE EXCEPTION 'IDEMPOTENCY_KEY_REUSED'; END IF;
   RETURN jsonb_build_object('requestId',v_existing.id,'status',v_existing.status,
      'replayed',true,'QAOnly',true);
 END IF;

 SELECT p.policy_config,p.category::text,
        p.policy_config#>>'{accrual_and_tenure,frequency}',
        coalesce(p.policy_config#>>'{unit_settings,tracking_unit}','DAYS')
 INTO v_cfg,v_cat,v_freq,v_unit
 FROM public.time_off_policies p WHERE p.tenant_id=p_org
  AND p.id=p_policy AND p.is_active
  AND EXISTS(
    SELECT 1 FROM public.employee_time_off_policy_assignments a
    WHERE a.tenant_id=p_org AND a.employee_id=v_emp AND a.policy_id=p_policy
      AND a.effective_from<=p_start AND
      (a.effective_to IS NULL OR a.effective_to>=p_end)
  );
 IF NOT FOUND THEN RAISE EXCEPTION 'POLICY_NOT_ASSIGNED_OR_INACTIVE'; END IF;
 -- Multi-day first release covers scheduled consecutive working days in DAYS.
 -- Hourly, holiday and multi-shift calculations remain in the advanced flow.
 IF v_cat NOT IN ('VACATION_STATUTORY','PERSONAL_PTO','COMP_TIME_USED','UNPAID_LEAVE')
   OR v_unit<>'DAYS'
   OR coalesce((v_cfg#>>'{request_constraints,require_attachment}')::boolean,false)
   OR (coalesce((v_cfg#>>'{request_constraints,require_attachment_after_consecutive_days}')::integer,0)>0
        AND (p_end-p_start+1)>coalesce((v_cfg#>>'{request_constraints,require_attachment_after_consecutive_days}')::integer,0))
 THEN RAISE EXCEPTION 'POLICY_REQUIRES_ADVANCED_REQUEST_FLOW'; END IF;

 SELECT count(*) INTO v_count FROM (
  SELECT d.day::date AS local_day,
    (SELECT count(*) FROM public.tt_shifts_scheduled s
     WHERE s.organization_id=p_org AND s.employee_id=v_emp
       AND s.status='SCHEDULED'
       AND (s.start_utc AT TIME ZONE v_zone)::date=d.day::date
       AND s.end_utc>s.start_utc
       AND s.expected_break_minutes>=0
       AND extract(epoch FROM (s.end_utc-s.start_utc))<=86400
    ) AS shifts
  FROM generate_series(p_start::timestamp,p_end::timestamp,'1 day') AS d(day)
 ) x WHERE x.shifts<>1;
 IF v_count<>0 THEN RAISE EXCEPTION 'COMPLETE_SCHEDULE_COVERAGE_REQUIRED'; END IF;

 IF coalesce((v_cfg#>>'{unit_settings,exclude_public_holidays}')::boolean,false)
 THEN
  IF v_region IS NULL THEN RAISE EXCEPTION 'EMPLOYEE_HOLIDAY_REGION_REQUIRED'; END IF;
  SELECT count(*),(array_agg(c.id))[1] INTO v_count,v_region_cal
    FROM public.tt_holiday_calendars c
    WHERE c.organization_id=p_org AND c.region_code=v_region;
  IF v_count<>1 THEN RAISE EXCEPTION 'UNAMBIGUOUS_HOLIDAY_CALENDAR_REQUIRED'; END IF;
  IF EXISTS(SELECT 1 FROM public.tt_holidays h
     WHERE h.calendar_id=v_region_cal AND h.holiday_date BETWEEN p_start AND p_end)
  THEN RAISE EXCEPTION 'HOLIDAY_IN_REQUEST_WINDOW'; END IF;
 END IF;

 v_days:=p_end-p_start+1;
 v_units:=v_days;
 IF v_cat<>'UNPAID_LEAVE' AND v_freq IS DISTINCT FROM 'NONE_UNLIMITED' THEN
   v_remain:=v_units;
   FOR v_lot IN
     SELECT b.id,v.available_units
     FROM public.employee_accrual_buckets b
     JOIN public.leave_bucket_balances v ON v.bucket_id=b.id
     WHERE b.tenant_id=p_org AND b.employee_id=v_emp AND b.policy_id=p_policy
       AND NOT b.is_closed AND b.cycle_label<>'__SYSTEM_CLEARING__'
       AND b.effective_from<=v_today
       AND (b.expires_at IS NULL OR b.expires_at>=p_end)
       AND v.available_units>0
     ORDER BY b.expires_at NULLS LAST,b.effective_from,b.id FOR UPDATE OF b
   LOOP
     v_take:=least(v_remain,v_lot.available_units);
     v_allocations:=v_allocations || jsonb_build_array(
       jsonb_build_object('bucketId',v_lot.id,'units',v_take));
     v_remain:=v_remain-v_take;
     EXIT WHEN v_remain<=0;
   END LOOP;
   IF v_remain>0 THEN RAISE EXCEPTION 'INSUFFICIENT_LEAVE_BALANCE'; END IF;
 END IF;

 v_req:=public.leave_submit_request(
   p_org,v_emp,p_policy,p_actor,p_start,p_end,
   'FULL_DAY'::public.day_portion_type,'FULL_DAY'::public.day_portion_type,
   NULL::numeric,v_days,v_units,'[]'::jsonb,v_reason,
   NULL::text,NULL::text,NULL::uuid,v_allocations,p_idempotency
 );
 RETURN jsonb_build_object('requestId',v_req,'status','PENDING_APPROVAL',
   'units',v_units,'trackingUnit','DAYS','fullDays',v_days,
   'QAOnly',true,'replayed',false);
END $function$

-- qa_leave_employee_policies(uuid,uuid)
CREATE OR REPLACE FUNCTION public.qa_leave_employee_policies(p_org uuid, p_actor uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
DECLARE v_emp uuid; v_count integer; v_policies jsonb;
BEGIN
 IF p_org IS NULL OR p_actor IS NULL THEN RAISE EXCEPTION 'INVALID_EMPLOYEE_CONTEXT'; END IF;
 IF NOT EXISTS (
   SELECT 1 FROM public.organizations o
   JOIN public.organization_memberships m ON m.organization_id=o.id
   JOIN public.profiles p ON p.id=m.user_id
   WHERE o.id=p_org AND o.active AND m.user_id=p_actor AND m.active
     AND p.status::text='active' AND p.deleted_at IS NULL
 ) OR NOT coalesce(codezero_private.company_member_access_allowed(p_org,p_actor),false)
 THEN RAISE EXCEPTION 'FORBIDDEN'; END IF;
 SELECT count(*),(array_agg(e.id))[1] INTO v_count,v_emp FROM public.tt_employees e
 WHERE e.organization_id=p_org AND e.user_id=p_actor AND e.active
   AND (e.terminated_on IS NULL OR e.terminated_on>=current_date);
 IF v_count<>1 THEN RAISE EXCEPTION 'EMPLOYEE_RECORD_NOT_UNIQUE_OR_MISSING'; END IF;
 SELECT coalesce(jsonb_agg(jsonb_build_object(
  'policyId',s.policy_id,'name',s.name,'category',s.category,
  'trackingUnit',s.tracking_unit,'availableUnits',s.available_units,
  'requiresAttachment',s.requires_attachment,'allowsOneDay',s.allows_one_day,
  'noticeDays',s.notice_days
 ) ORDER BY s.name,s.policy_id),'[]'::jsonb) INTO v_policies
 FROM (
   SELECT p.id AS policy_id,p.name::text AS name,p.category::text AS category,
    coalesce(p.policy_config#>>'{unit_settings,tracking_unit}','DAYS') AS tracking_unit,
    coalesce((SELECT sum(greatest(b.available_units,0))
      FROM public.leave_bucket_balances b
      WHERE b.tenant_id=p_org AND b.employee_id=v_emp
        AND b.policy_id=p.id AND b.effective_from<=current_date
        AND (b.expires_at IS NULL OR b.expires_at>=current_date)),0) AS available_units,
    coalesce((p.policy_config#>>'{request_constraints,require_attachment}')::boolean,false) AS requires_attachment,
    p.category::text IN ('VACATION_STATUTORY','PERSONAL_PTO','COMP_TIME_USED','UNPAID_LEAVE')
       AND NOT coalesce((p.policy_config#>>'{request_constraints,require_attachment}')::boolean,false)
      AS allows_one_day,
    coalesce((p.policy_config#>>'{request_constraints,min_advance_notice_days}')::integer,0) AS notice_days
   FROM public.employee_time_off_policy_assignments a
   JOIN public.time_off_policies p ON p.id=a.policy_id AND p.tenant_id=a.tenant_id
   WHERE a.tenant_id=p_org AND a.employee_id=v_emp
     AND a.effective_from<=current_date
     AND (a.effective_to IS NULL OR a.effective_to>=current_date)
     AND p.is_active
 ) s;
 RETURN jsonb_build_object('employeeId',v_emp,'policies',v_policies,
   'status','QA_ONLY','fullDayOnly',true,'serverCalculatesUnits',true);
END $function$

