-- SNAPSHOT ONLY - NOT A PRODUCTION MIGRATION
-- Exported from isolated Supabase QA (2026-11-05)
-- Requires core PR #584; verify dependencies and reauthor reviewed migrations.
-- Functions alphabetized for review, NOT for migration execution.

-- qa_leave_employee_submit_calendar_range(uuid,uuid,uuid,date,date,text,uuid)
CREATE OR REPLACE FUNCTION public.qa_leave_employee_submit_calendar_range(p_org uuid, p_actor uuid, p_policy uuid, p_start date, p_end date, p_reason text, p_idempotency uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
DECLARE
 v_emp uuid;v_zone text;v_count int;v_reason text;
 v_quote jsonb;v_units numeric(12,4);v_days int;v_excluded jsonb;
 v_category text;v_frequency text;v_left numeric(12,4);v_take numeric(12,4);
 v_allocation jsonb:='[]'::jsonb;v_lot record;v_req uuid;
 v_existing public.leave_requests%rowtype;d date;
BEGIN
 IF p_org IS NULL OR p_actor IS NULL OR p_policy IS NULL
   OR p_start IS NULL OR p_end IS NULL OR p_reason IS NULL
   OR length(p_reason)>500 OR p_idempotency IS NULL
   OR p_end<p_start OR p_end-p_start NOT BETWEEN 1 AND 29
 THEN RAISE EXCEPTION 'INVALID_CALENDAR_LEAVE_SUBMISSION'; END IF;
 v_reason:=nullif(btrim(p_reason),'');
 IF NOT EXISTS(
   SELECT 1 FROM public.organizations o
   JOIN public.organization_memberships m ON m.organization_id=o.id
   JOIN public.profiles p ON p.id=m.user_id
   WHERE o.id=p_org AND o.active AND m.user_id=p_actor AND m.active
     AND p.status::text='active' AND p.deleted_at IS NULL
 ) OR NOT coalesce(codezero_private.company_member_access_allowed(p_org,p_actor),false)
 THEN RAISE EXCEPTION 'FORBIDDEN'; END IF;

 SELECT count(*),(array_agg(e.id))[1],
        (array_agg(coalesce(e.timezone,b.timezone,orgs.default_timezone)))[1]
 INTO v_count,v_emp,v_zone
 FROM public.tt_employees e
 LEFT JOIN public.tt_branches b ON b.id=e.branch_id AND b.organization_id=e.organization_id
 LEFT JOIN public.tt_organization_settings orgs ON orgs.organization_id=e.organization_id
 WHERE e.organization_id=p_org AND e.user_id=p_actor AND e.active
   AND (e.terminated_on IS NULL OR e.terminated_on>=p_end);
 IF v_count<>1 OR v_zone IS NULL THEN RAISE EXCEPTION 'EMPLOYEE_NOT_CONFIGURED'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(p_org::text||v_emp::text,0));
 FOR d IN SELECT x::date FROM generate_series(p_start::timestamp,p_end::timestamp,
     interval '1 day') AS x ORDER BY 1 LOOP
   PERFORM pg_advisory_xact_lock(hashtextextended(
      'qa-rest:'||p_org::text||v_emp::text||d::text,0));
 END LOOP;
 -- Lock scheduled shifts while checking calendar and booking the request.
 PERFORM 1 FROM public.tt_shifts_scheduled s
 WHERE s.organization_id=p_org AND s.employee_id=v_emp
   AND (s.start_utc AT TIME ZONE v_zone)::date BETWEEN p_start AND p_end
 FOR SHARE;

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

 v_quote:=public.qa_leave_employee_calendar_preview(p_org,p_actor,p_policy,p_start,p_end);
 IF NOT COALESCE((v_quote->>'ready')::boolean,false)
 THEN RAISE EXCEPTION 'CALENDAR_NOT_READY: %',coalesce(v_quote->>'reason','UNKNOWN'); END IF;

 v_units:=(v_quote->>'deductibleUnits')::numeric;
 v_days:=(v_quote->>'calendarDays')::int;
 v_excluded:=v_quote->'excludedDates';
 IF v_units<=0 OR jsonb_typeof(v_excluded)<>'array'
 THEN RAISE EXCEPTION 'INVALID_CALENDAR_QUOTE'; END IF;
 SELECT p.category::text,p.policy_config#>>'{accrual_and_tenure,frequency}'
 INTO v_category,v_frequency FROM public.time_off_policies p
 WHERE p.id=p_policy AND p.tenant_id=p_org;

 IF v_category<>'UNPAID_LEAVE' AND v_frequency IS DISTINCT FROM 'NONE_UNLIMITED' THEN
   v_left:=v_units;
   FOR v_lot IN
     SELECT b.id,v.available_units
     FROM public.employee_accrual_buckets b
     JOIN public.leave_bucket_balances v ON v.bucket_id=b.id
     WHERE b.tenant_id=p_org AND b.employee_id=v_emp AND b.policy_id=p_policy
       AND NOT b.is_closed AND b.cycle_label<>'__SYSTEM_CLEARING__'
       AND b.effective_from<=(now() AT TIME ZONE v_zone)::date
       AND (b.expires_at IS NULL OR b.expires_at>=p_end)
       AND v.available_units>0
     ORDER BY b.expires_at NULLS LAST,b.effective_from,b.id FOR UPDATE OF b
   LOOP
     v_take:=least(v_left,v_lot.available_units);
     v_allocation:=v_allocation || jsonb_build_array(
       jsonb_build_object('bucketId',v_lot.id,'units',v_take));
     v_left:=v_left-v_take;
     EXIT WHEN v_left<=0;
   END LOOP;
   IF v_left>0 THEN RAISE EXCEPTION 'INSUFFICIENT_LEAVE_BALANCE'; END IF;
 END IF;

 v_req:=public.leave_submit_request(
   p_org,v_emp,p_policy,p_actor,p_start,p_end,
   'FULL_DAY'::public.day_portion_type,'FULL_DAY'::public.day_portion_type,
   NULL::numeric,v_days,v_units,v_excluded,v_reason,
   NULL::text,NULL::text,NULL::uuid,v_allocation,p_idempotency
 );
 RETURN jsonb_build_object('requestId',v_req,'status','PENDING_APPROVAL',
    'units',v_units,'calendarDays',v_days,
    'excludedDates',v_excluded,'QAOnly',true,'replayed',false);
END $function$

-- qa_leave_employee_submit_imss(uuid,uuid,uuid,date,date,uuid)
CREATE OR REPLACE FUNCTION public.qa_leave_employee_submit_imss(p_org uuid, p_actor uuid, p_policy uuid, p_start date, p_end date, p_idempotency uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
DECLARE v_emp uuid;v_count int;v_zone text;v_today date;
 v_existing public.leave_requests%rowtype;v_request uuid;v_days int;
BEGIN
 IF p_org IS NULL OR p_actor IS NULL OR p_policy IS NULL
  OR p_start IS NULL OR p_end IS NULL OR p_idempotency IS NULL
  OR p_end<p_start OR p_end-p_start>29
 THEN RAISE EXCEPTION 'INVALID_IMSS_REQUEST'; END IF;
 IF NOT EXISTS(
  SELECT 1 FROM public.organizations o
  JOIN public.organization_memberships m ON m.organization_id=o.id
  JOIN public.profiles p ON p.id=m.user_id
  WHERE o.id=p_org AND o.active AND m.active AND m.user_id=p_actor
    AND p.status::text='active' AND p.deleted_at IS NULL
 ) OR NOT coalesce(codezero_private.company_member_access_allowed(p_org,p_actor),false)
 THEN RAISE EXCEPTION 'FORBIDDEN'; END IF;
 SELECT count(*),(array_agg(e.id))[1],
   (array_agg(coalesce(e.timezone,b.timezone,o.default_timezone)))[1]
 INTO v_count,v_emp,v_zone
 FROM public.tt_employees e
 LEFT JOIN public.tt_branches b ON b.id=e.branch_id AND b.organization_id=e.organization_id
 LEFT JOIN public.tt_organization_settings o ON o.organization_id=e.organization_id
 WHERE e.organization_id=p_org AND e.user_id=p_actor AND e.active
   AND (e.terminated_on IS NULL OR e.terminated_on>=p_end);
 IF v_count<>1 OR v_zone IS NULL THEN RAISE EXCEPTION 'EMPLOYEE_NOT_CONFIGURED'; END IF;
 v_today:=(now() at time zone v_zone)::date;
 IF p_start<v_today-30 OR p_start>v_today+30
   OR p_end>v_today+30 THEN RAISE EXCEPTION 'IMSS_DATE_OUTSIDE_QA_WINDOW'; END IF;
 IF NOT EXISTS(
   SELECT 1 FROM public.time_off_policies p
   JOIN public.employee_time_off_policy_assignments a
     ON a.tenant_id=p.tenant_id AND a.policy_id=p.id
   WHERE p.tenant_id=p_org AND p.id=p_policy
     AND p.category='SICK_LEAVE_SOCIAL_SECURITY'
     AND p.jurisdiction_code='MX_LFT' AND p.is_active
     AND a.employee_id=v_emp AND a.effective_from<=p_start
     AND (a.effective_to IS NULL OR a.effective_to>=p_end)
 ) THEN RAISE EXCEPTION 'IMSS_POLICY_NOT_ASSIGNED'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(p_org::text||v_emp::text,0));
 SELECT r.* INTO v_existing FROM public.leave_request_commands c
 JOIN public.leave_requests r ON r.tenant_id=c.tenant_id AND r.id=c.request_id
 WHERE c.tenant_id=p_org AND c.idempotency_key=p_idempotency;
 IF FOUND THEN
   IF v_existing.employee_id<>v_emp OR v_existing.policy_id<>p_policy
    OR v_existing.start_date<>p_start OR v_existing.end_date<>p_end
    OR v_existing.employee_reason IS DISTINCT FROM 'Incapacidad reportada: documento sujeto a revisión de RR. HH.'
   THEN RAISE EXCEPTION 'IDEMPOTENCY_KEY_REUSED'; END IF;
   RETURN jsonb_build_object('requestId',v_existing.id,'status',v_existing.status,
     'replayed',true,'QAOnly',true);
 END IF;
 v_days:=p_end-p_start+1;
 v_request:=public.leave_submit_request(
  p_org,v_emp,p_policy,p_actor,p_start,p_end,
  'FULL_DAY'::public.day_portion_type,'FULL_DAY'::public.day_portion_type,
  NULL::numeric,v_days,v_days,'[]'::jsonb,
  'Incapacidad reportada: documento sujeto a revisión de RR. HH.',
  NULL::text,NULL::text,NULL::uuid,'[]'::jsonb,p_idempotency
 );
 RETURN jsonb_build_object('requestId',v_request,'status','PENDING_APPROVAL',
  'calendarDays',v_days,'noPayrollCalculated',true,
  'requiresImssEvidence',true,'QAOnly',true,'replayed',false);
END $function$

-- qa_leave_evidence_file_access(uuid,uuid,uuid)
CREATE OR REPLACE FUNCTION public.qa_leave_evidence_file_access(p_org uuid, p_actor uuid, p_document uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
DECLARE v_path text;v_mime text;v_employee_actor uuid;v_hr boolean;v_request uuid;
BEGIN
 SELECT d.object_key,d.mime_type,e.user_id,d.request_id
 INTO v_path,v_mime,v_employee_actor,v_request
 FROM public.qa_leave_document_metadata d JOIN public.tt_employees e
   ON e.organization_id=d.tenant_id AND e.id=d.employee_id
 WHERE d.tenant_id=p_org AND d.id=p_document;
 SELECT EXISTS(
  SELECT 1 FROM public.organizations o JOIN public.organization_memberships m ON m.organization_id=o.id
  JOIN public.profiles p ON p.id=m.user_id
  WHERE o.id=p_org AND o.active AND m.active AND m.user_id=p_actor
   AND m.role IN ('owner','admin') AND p.status::text='active' AND p.deleted_at IS NULL
 ) INTO v_hr;
 IF v_path IS NULL OR
  NOT EXISTS(SELECT 1 FROM public.organization_memberships m
   JOIN public.profiles p ON p.id=m.user_id
   WHERE m.organization_id=p_org AND m.user_id=p_actor AND m.active
    AND p.status::text='active' AND p.deleted_at IS NULL)
  OR NOT coalesce(codezero_private.company_member_access_allowed(p_org,p_actor),false)
  OR (v_employee_actor IS DISTINCT FROM p_actor AND NOT v_hr)
 THEN RAISE EXCEPTION 'FORBIDDEN'; END IF;
 IF public.qa_leave_document_scan_state(p_org,p_document)<>'CLEAN'
 THEN RAISE EXCEPTION 'DOCUMENT_QUARANTINED_PENDING_SCAN'; END IF;
 RETURN jsonb_build_object('objectKey',v_path,'mimeType',v_mime,'requestId',v_request);
END $function$

-- qa_leave_evidence_hr_review(uuid,uuid,uuid,text,text)
CREATE OR REPLACE FUNCTION public.qa_leave_evidence_hr_review(p_org uuid, p_actor uuid, p_document uuid, p_decision text, p_notes text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
DECLARE v_doc public.qa_leave_document_metadata%rowtype;
 v_employee_user uuid;v_status text;v_existing public.qa_leave_document_reviews%rowtype;
 v_review_id bigint;
BEGIN
 IF p_org IS NULL OR p_actor IS NULL OR p_document IS NULL
   OR p_decision NOT IN ('ACCEPT','REJECT')
   OR p_notes IS NULL OR char_length(btrim(p_notes)) NOT BETWEEN 8 AND 500
 THEN RAISE EXCEPTION 'INVALID_HR_REVIEW'; END IF;
 IF NOT EXISTS(
  SELECT 1 FROM public.organizations o
  JOIN public.organization_memberships m ON m.organization_id=o.id
  JOIN public.profiles p ON p.id=m.user_id
  WHERE o.id=p_org AND o.active AND m.active AND m.user_id=p_actor
   AND m.role IN ('owner','admin') AND p.status::text='active' AND p.deleted_at IS NULL
 ) OR NOT coalesce(codezero_private.company_member_access_allowed(p_org,p_actor),false)
 THEN RAISE EXCEPTION 'FORBIDDEN'; END IF;
 SELECT * INTO v_doc FROM public.qa_leave_document_metadata d
 WHERE d.tenant_id=p_org AND d.id=p_document;
 IF NOT FOUND THEN RAISE EXCEPTION 'DOCUMENT_NOT_FOUND'; END IF;
 SELECT e.user_id,r.status::text INTO v_employee_user,v_status
 FROM public.leave_requests r JOIN public.tt_employees e
   ON e.organization_id=r.tenant_id AND e.id=r.employee_id
 WHERE r.tenant_id=p_org AND r.id=v_doc.request_id FOR UPDATE OF r;
 IF NOT FOUND OR v_employee_user IS NULL OR v_employee_user=p_actor
 THEN RAISE EXCEPTION 'HR_SELF_REVIEW_FORBIDDEN'; END IF;
 SELECT * INTO v_existing FROM public.qa_leave_document_reviews
 WHERE document_id=p_document;
 IF FOUND THEN
  IF v_existing.decision<>p_decision
    OR v_existing.reviewer_id<>p_actor
    OR v_existing.notes<>btrim(p_notes)
  THEN RAISE EXCEPTION 'REVIEW_ALREADY_FINALIZED'; END IF;
  RETURN jsonb_build_object('reviewId',v_existing.id,'decision',v_existing.decision,
    'replayed',true,'QAOnly',true);
 END IF;
 IF v_status<>'PENDING_APPROVAL' THEN RAISE EXCEPTION 'REQUEST_NOT_REVIEWABLE'; END IF;
 IF p_decision='ACCEPT' AND public.qa_leave_document_scan_state(p_org,p_document)<>'CLEAN'
 THEN RAISE EXCEPTION 'DOCUMENT_NOT_CLEARED_BY_SECURITY_SCANNER'; END IF;
 IF p_decision='ACCEPT' AND EXISTS(
    SELECT 1 FROM public.qa_leave_document_reviews rev
    JOIN public.qa_leave_document_metadata d ON d.id=rev.document_id
    WHERE d.tenant_id=p_org AND d.request_id=v_doc.request_id
     AND rev.decision='ACCEPT'
 ) THEN RAISE EXCEPTION 'REQUEST_ALREADY_HAS_ACCEPTED_EVIDENCE'; END IF;
 INSERT INTO public.qa_leave_document_reviews(
    tenant_id,document_id,reviewer_id,decision,notes
 ) VALUES(p_org,p_document,p_actor,p_decision,btrim(p_notes))
 RETURNING id INTO v_review_id;
 IF p_decision='ACCEPT' THEN
  UPDATE public.leave_requests r
  SET attachment_url='qa-evidence://document/'||v_doc.id::text,
      social_security_certificate_folio=
        CASE WHEN v_doc.kind='IMSS_CERTIFICATE' THEN v_doc.folio
             ELSE r.social_security_certificate_folio END,
      updated_at=now()
  WHERE r.id=v_doc.request_id AND r.tenant_id=p_org
    AND r.status='PENDING_APPROVAL';
  IF NOT FOUND THEN RAISE EXCEPTION 'REQUEST_NO_LONGER_PENDING'; END IF;
 END IF;
 RETURN jsonb_build_object('reviewId',v_review_id,'decision',p_decision,
  'documentId',p_document,'replayed',false,'QAOnly',true);
END $function$

-- qa_leave_evidence_list(uuid,uuid,uuid)
CREATE OR REPLACE FUNCTION public.qa_leave_evidence_list(p_org uuid, p_actor uuid, p_request uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
DECLARE v_employee_actor uuid;v_is_hr boolean;v_documents jsonb;
BEGIN
 SELECT e.user_id INTO v_employee_actor FROM public.leave_requests r
 JOIN public.tt_employees e ON e.id=r.employee_id AND e.organization_id=r.tenant_id
 WHERE r.tenant_id=p_org AND r.id=p_request;
 SELECT EXISTS(
  SELECT 1 FROM public.organizations o
  JOIN public.organization_memberships m ON m.organization_id=o.id
  JOIN public.profiles p ON p.id=m.user_id
  WHERE o.id=p_org AND o.active AND m.active AND m.user_id=p_actor
    AND m.role IN ('owner','admin') AND p.status::text='active' AND p.deleted_at IS NULL
 ) INTO v_is_hr;
 IF v_employee_actor IS NULL OR
  NOT EXISTS(
   SELECT 1 FROM public.organizations o JOIN public.organization_memberships m ON m.organization_id=o.id
   JOIN public.profiles p ON p.id=m.user_id WHERE o.id=p_org AND o.active
      AND m.user_id=p_actor AND m.active AND p.status::text='active' AND p.deleted_at IS NULL
  )
  OR NOT coalesce(codezero_private.company_member_access_allowed(p_org,p_actor),false)
  OR (v_employee_actor IS DISTINCT FROM p_actor AND NOT v_is_hr)
 THEN RAISE EXCEPTION 'FORBIDDEN'; END IF;
 SELECT coalesce(jsonb_agg(jsonb_build_object(
   'documentId',d.id,'kind',d.kind,'bytes',d.size_bytes,
   'submittedAt',d.created_at,'folio',CASE WHEN v_is_hr OR v_employee_actor=p_actor THEN d.folio ELSE NULL END,
   'review',coalesce(rev.decision,'PENDING'),'securityScan',public.qa_leave_document_scan_state(p_org,d.id),'reviewedAt',rev.decided_at
 ) ORDER BY d.created_at DESC),'[]'::jsonb) INTO v_documents
 FROM public.qa_leave_document_metadata d
 LEFT JOIN public.qa_leave_document_reviews rev ON rev.document_id=d.id
 WHERE d.tenant_id=p_org AND d.request_id=p_request;
 RETURN jsonb_build_object('requestId',p_request,'documents',v_documents,'QAOnly',true);
END $function$

-- qa_leave_evidence_preflight(uuid,uuid,uuid,text,text,integer,text)
CREATE OR REPLACE FUNCTION public.qa_leave_evidence_preflight(p_org uuid, p_actor uuid, p_request uuid, p_kind text, p_mime text, p_bytes integer, p_folio text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
DECLARE v_employee uuid;v_category text;v_jurisdiction text;v_status text;
BEGIN
 IF p_org IS NULL OR p_actor IS NULL OR p_request IS NULL
  OR p_kind NOT IN ('IMSS_CERTIFICATE','MEDICAL_SUPPORT','GENERAL_SUPPORT')
  OR p_mime NOT IN ('application/pdf','image/png','image/jpeg')
  OR p_bytes IS NULL OR p_bytes<1 OR p_bytes>5242880
  OR (p_kind='IMSS_CERTIFICATE' AND
      (p_folio IS NULL OR p_folio !~ '^[A-Za-z0-9.-]{5,64}$'))
  OR (p_kind<>'IMSS_CERTIFICATE' AND p_folio IS NOT NULL)
 THEN RAISE EXCEPTION 'INVALID_EVIDENCE_UPLOAD'; END IF;
 IF NOT EXISTS (
  SELECT 1 FROM public.organizations o
   JOIN public.organization_memberships m ON m.organization_id=o.id
   JOIN public.profiles profile ON profile.id=m.user_id
  WHERE o.id=p_org AND o.active AND m.active AND m.user_id=p_actor
   AND profile.status::text='active' AND profile.deleted_at IS NULL
 ) OR NOT coalesce(codezero_private.company_member_access_allowed(p_org,p_actor),false)
 THEN RAISE EXCEPTION 'FORBIDDEN'; END IF;
 SELECT r.employee_id,r.status::text,pol.category::text,pol.jurisdiction_code
 INTO v_employee,v_status,v_category,v_jurisdiction
 FROM public.leave_requests r
 JOIN public.tt_employees e ON e.id=r.employee_id AND e.organization_id=r.tenant_id
 JOIN public.time_off_policies pol ON pol.id=r.policy_id AND pol.tenant_id=r.tenant_id
 WHERE r.tenant_id=p_org AND r.id=p_request AND r.status='PENDING_APPROVAL'
   AND e.user_id=p_actor AND e.active;
 IF NOT FOUND THEN RAISE EXCEPTION 'EVIDENCE_REQUEST_NOT_AVAILABLE'; END IF;
 IF p_kind='IMSS_CERTIFICATE' AND
   NOT(v_category='SICK_LEAVE_SOCIAL_SECURITY' AND v_jurisdiction='MX_LFT')
 THEN RAISE EXCEPTION 'IMSS_ONLY_FOR_MX_SOCIAL_SECURITY'; END IF;
 IF EXISTS (
  SELECT 1 FROM public.qa_leave_document_reviews rev
  JOIN public.qa_leave_document_metadata m ON m.id=rev.document_id
  WHERE m.tenant_id=p_org AND m.request_id=p_request AND rev.decision='ACCEPT'
 ) THEN RAISE EXCEPTION 'EVIDENCE_ALREADY_ACCEPTED'; END IF;
 IF (SELECT count(*) FROM public.qa_leave_document_metadata m
     WHERE m.tenant_id=p_org AND m.request_id=p_request)>=4
 THEN RAISE EXCEPTION 'EVIDENCE_LIMIT_REACHED'; END IF;
 RETURN jsonb_build_object('allowed',true,'employeeId',v_employee,'requestId',p_request,
   'kind',p_kind,'maxBytes',5242880);
END $function$

-- qa_leave_evidence_register(uuid,uuid,uuid,text,text,integer,text,text,text)
CREATE OR REPLACE FUNCTION public.qa_leave_evidence_register(p_org uuid, p_actor uuid, p_request uuid, p_kind text, p_mime text, p_bytes integer, p_folio text, p_key text, p_sha256 text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
DECLARE v_preflight jsonb;v_id uuid;v_expect text;
BEGIN
 IF p_key IS NULL OR length(p_key)>230 OR
   p_sha256 IS NULL OR p_sha256 !~ '^[a-f0-9]{64}$'
 THEN RAISE EXCEPTION 'INVALID_EVIDENCE_PATH_OR_HASH'; END IF;
 v_expect=p_org::text||'/'||p_request::text||'/';
 IF left(p_key,length(v_expect))<>v_expect
   OR p_key !~ '^[a-f0-9-]+/[a-f0-9-]+/[a-f0-9-]+\.(pdf|png|jpg)$'
   OR (p_mime='application/pdf' AND right(p_key,4)<>'.pdf')
   OR (p_mime='image/png' AND right(p_key,4)<>'.png')
   OR (p_mime='image/jpeg' AND right(p_key,4)<>'.jpg')
 THEN RAISE EXCEPTION 'EVIDENCE_PATH_NOT_ALLOWED'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('evidence:'||p_org::text||p_request::text,0));
 v_preflight:=public.qa_leave_evidence_preflight(
   p_org,p_actor,p_request,p_kind,p_mime,p_bytes,p_folio);
 IF NOT EXISTS(
   SELECT 1 FROM storage.objects object
   WHERE object.bucket_id='qa-leave-evidence' AND object.name=p_key
     AND (object.metadata->>'size')::bigint=p_bytes
 ) THEN RAISE EXCEPTION 'EVIDENCE_OBJECT_NOT_VERIFIED'; END IF;
 INSERT INTO public.qa_leave_document_metadata(
   tenant_id,employee_id,request_id,kind,folio,object_key,
   mime_type,size_bytes,sha256_hex,submitted_by
 ) VALUES(p_org,(v_preflight->>'employeeId')::uuid,p_request,p_kind,p_folio,
   p_key,p_mime,p_bytes,p_sha256,p_actor)
 RETURNING id INTO v_id;
 RETURN jsonb_build_object('documentId',v_id,'state','QUARANTINED_PENDING_SCAN',
   'requestId',p_request,'QAOnly',true);
END $function$

-- qa_leave_exception_create(uuid,uuid,uuid,text,text,uuid)
CREATE OR REPLACE FUNCTION public.qa_leave_exception_create(p_org uuid, p_actor uuid, p_request uuid, p_kind text, p_explanation text, p_idempotency uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
DECLARE
 r public.leave_requests%rowtype;owner_user uuid;tz text;category text;
 previous public.qa_leave_exception_cases%rowtype;case_id uuid;
BEGIN
 IF p_org IS NULL OR p_actor IS NULL OR p_request IS NULL
  OR p_idempotency IS NULL OR p_kind NOT IN
   ('MEDICAL_DOCUMENT_CORRECTION','LEAVE_ALREADY_STARTED','ATTENDANCE_DISCREPANCY')
  OR p_explanation IS NULL OR length(btrim(p_explanation)) NOT BETWEEN 12 AND 500
 THEN RAISE EXCEPTION 'INVALID_EXCEPTION_CASE_INPUT'; END IF;
 IF NOT EXISTS(
  SELECT 1 FROM public.organizations o
  JOIN public.organization_memberships m ON m.organization_id=o.id
  JOIN public.profiles p ON p.id=m.user_id
  WHERE o.id=p_org AND o.active AND m.active AND m.user_id=p_actor
   AND p.status::text='active' AND p.deleted_at IS NULL
 ) OR NOT COALESCE(codezero_private.company_member_access_allowed(p_org,p_actor),false)
 THEN RAISE EXCEPTION 'FORBIDDEN'; END IF;
 SELECT * INTO r FROM public.leave_requests
 WHERE tenant_id=p_org AND id=p_request FOR KEY SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'LEAVE_REQUEST_NOT_FOUND'; END IF;
 SELECT e.user_id,coalesce(e.timezone,b.timezone,settings.default_timezone)
 INTO owner_user,tz
 FROM public.tt_employees e
 LEFT JOIN public.tt_branches b ON b.organization_id=e.organization_id AND b.id=e.branch_id
 LEFT JOIN public.tt_organization_settings settings ON settings.organization_id=e.organization_id
 WHERE e.organization_id=p_org AND e.id=r.employee_id;
 IF owner_user IS DISTINCT FROM p_actor OR tz IS NULL
 THEN RAISE EXCEPTION 'ONLY_EMPLOYEE_CAN_REQUEST_REVIEW'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('qa-exception:'||p_org::text||p_request::text||p_kind,0));
 SELECT * INTO previous FROM public.qa_leave_exception_cases c
 WHERE c.tenant_id=p_org AND c.idempotency_key=p_idempotency;
 IF FOUND THEN
   IF previous.request_id<>p_request OR previous.requested_by_actor_id<>p_actor
     OR previous.case_type<>p_kind OR previous.explanation<>btrim(p_explanation)
   THEN RAISE EXCEPTION 'IDEMPOTENCY_KEY_REUSED'; END IF;
   RETURN jsonb_build_object('caseId',previous.id,'state','REGISTERED',
     'replayed',true,'QAOnly',true);
 END IF;
 IF EXISTS(SELECT 1 FROM public.qa_leave_exception_cases c
   WHERE c.tenant_id=p_org AND c.request_id=p_request AND c.case_type=p_kind)
 THEN RAISE EXCEPTION 'CASE_ALREADY_REGISTERED_FOR_REQUEST'; END IF;
 IF p_kind='LEAVE_ALREADY_STARTED' THEN
   IF r.status<>'APPROVED' OR r.start_date>(now() AT TIME ZONE tz)::date
   THEN RAISE EXCEPTION 'ACTIVE_LEAVE_REQUIRED'; END IF;
 ELSIF p_kind='MEDICAL_DOCUMENT_CORRECTION' THEN
   SELECT pol.category::text INTO category FROM public.time_off_policies pol
   WHERE pol.tenant_id=p_org AND pol.id=r.policy_id;
   IF category<>'SICK_LEAVE_SOCIAL_SECURITY' AND
      NOT EXISTS(SELECT 1 FROM public.qa_leave_document_metadata d
        WHERE d.tenant_id=p_org AND d.request_id=p_request)
   THEN RAISE EXCEPTION 'MEDICAL_CASE_REQUIRES_MEDICAL_REQUEST_OR_DOCUMENT'; END IF;
 ELSIF p_kind='ATTENDANCE_DISCREPANCY' THEN
   IF NOT EXISTS(SELECT 1 FROM public.tt_work_sessions w
     WHERE w.organization_id=p_org AND w.employee_id=r.employee_id
       AND (w.work_date_local BETWEEN r.start_date AND r.end_date
          OR (w.clock_in_utc AT TIME ZONE tz)::date BETWEEN r.start_date AND r.end_date))
    AND NOT EXISTS(SELECT 1 FROM public.tt_time_punches_raw pp
     WHERE pp.organization_id=p_org AND pp.employee_id=r.employee_id
       AND (pp.recorded_at_utc AT TIME ZONE tz)::date BETWEEN r.start_date AND r.end_date)
    AND NOT EXISTS(SELECT 1 FROM public.leave_shift_reconciliation_runs z
     JOIN public.tt_shifts_scheduled shift ON shift.id=z.shift_id AND shift.organization_id=z.tenant_id
     WHERE z.tenant_id=p_org AND z.employee_id=r.employee_id
       AND (shift.start_utc AT TIME ZONE tz)::date BETWEEN r.start_date AND r.end_date)
   THEN RAISE EXCEPTION 'ATTENDANCE_EVIDENCE_REQUIRED'; END IF;
 END IF;
 INSERT INTO public.qa_leave_exception_cases(
   tenant_id,request_id,employee_id,requested_by_actor_id,case_type,
   explanation,idempotency_key)
 VALUES(p_org,p_request,r.employee_id,p_actor,p_kind,btrim(p_explanation),p_idempotency)
 RETURNING id INTO case_id;
 RETURN jsonb_build_object('caseId',case_id,'state','REGISTERED','replayed',false,
   'QAOnly',true,'balancesUnchanged',true,'payrollUnchanged',true);
END $function$

-- qa_leave_exception_list(uuid,uuid,integer)
CREATE OR REPLACE FUNCTION public.qa_leave_exception_list(p_org uuid, p_actor uuid, p_limit integer DEFAULT 30)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
DECLARE
 is_hr boolean;items jsonb;
BEGIN
 IF p_org IS NULL OR p_actor IS NULL OR p_limit IS NULL OR p_limit NOT BETWEEN 1 AND 50
 THEN RAISE EXCEPTION 'INVALID_EXCEPTION_LIST'; END IF;
 SELECT EXISTS(SELECT 1 FROM public.organizations o
  JOIN public.organization_memberships m ON m.organization_id=o.id
  JOIN public.profiles pr ON pr.id=m.user_id
  WHERE o.id=p_org AND o.active AND m.user_id=p_actor AND m.active
    AND m.role IN ('owner','admin') AND pr.status::text='active' AND pr.deleted_at IS NULL
 ) INTO is_hr;
 IF NOT EXISTS(
  SELECT 1 FROM public.organizations o
  JOIN public.organization_memberships m ON m.organization_id=o.id
  JOIN public.profiles pr ON pr.id=m.user_id
  WHERE o.id=p_org AND o.active AND m.user_id=p_actor AND m.active
    AND pr.status::text='active' AND pr.deleted_at IS NULL
 ) OR NOT coalesce(codezero_private.company_member_access_allowed(p_org,p_actor),false)
 THEN RAISE EXCEPTION 'FORBIDDEN'; END IF;
 SELECT coalesce(jsonb_agg(item ORDER BY created_at DESC),'[]'::jsonb) INTO items
 FROM (
  SELECT c.created_at,
   jsonb_build_object('caseId',c.id,'requestId',c.request_id,
     'caseType',c.case_type,'createdAt',c.created_at,
     'status',coalesce(event.action,'REGISTERED'),
     'lastReviewedAt',event.created_at,
     'explanation',c.explanation) AS item
  FROM public.qa_leave_exception_cases c
  LEFT JOIN LATERAL (SELECT e.action,e.created_at
     FROM public.qa_leave_exception_events e
     WHERE e.tenant_id=c.tenant_id AND e.case_id=c.id
     ORDER BY e.id DESC LIMIT 1) event ON TRUE
  WHERE c.tenant_id=p_org AND (is_hr OR c.requested_by_actor_id=p_actor)
  ORDER BY c.created_at DESC,c.id DESC LIMIT p_limit
 ) rows;
 RETURN jsonb_build_object('cases',items,'readOnly',true,'QAOnly',true);
END $function$

-- qa_leave_exception_review(uuid,uuid,uuid,text,text,uuid)
CREATE OR REPLACE FUNCTION public.qa_leave_exception_review(p_org uuid, p_actor uuid, p_case uuid, p_action text, p_note text, p_idempotency uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
DECLARE c public.qa_leave_exception_cases%rowtype;
  previous public.qa_leave_exception_events%rowtype;
  last_action text; new_id bigint;
BEGIN
 IF p_org IS NULL OR p_actor IS NULL OR p_case IS NULL OR p_idempotency IS NULL
  OR p_action NOT IN ('REQUEST_INFORMATION','ESCALATE_MANUAL_CORRECTION','CLOSE_WITHOUT_CHANGE')
  OR p_note IS NULL OR length(btrim(p_note)) NOT BETWEEN 12 AND 500
 THEN RAISE EXCEPTION 'INVALID_EXCEPTION_REVIEW'; END IF;
 IF NOT EXISTS(
  SELECT 1 FROM public.organizations o
  JOIN public.organization_memberships m ON m.organization_id=o.id
  JOIN public.profiles pr ON pr.id=m.user_id
  WHERE o.id=p_org AND o.active AND m.user_id=p_actor AND m.active
   AND m.role IN ('owner','admin') AND pr.status::text='active' AND pr.deleted_at IS NULL
 ) OR NOT coalesce(codezero_private.company_member_access_allowed(p_org,p_actor),false)
 THEN RAISE EXCEPTION 'FORBIDDEN'; END IF;
 SELECT * INTO c FROM public.qa_leave_exception_cases WHERE tenant_id=p_org AND id=p_case FOR KEY SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'CASE_NOT_FOUND'; END IF;
 IF c.requested_by_actor_id=p_actor THEN RAISE EXCEPTION 'SELF_REVIEW_FORBIDDEN'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('qa-case-review:'||p_org::text||p_case::text,0));
 SELECT * INTO previous FROM public.qa_leave_exception_events
 WHERE tenant_id=p_org AND idempotency_key=p_idempotency;
 IF FOUND THEN
  IF previous.case_id<>p_case OR previous.actor_id<>p_actor
    OR previous.action<>p_action OR previous.note<>btrim(p_note)
  THEN RAISE EXCEPTION 'IDEMPOTENCY_KEY_REUSED'; END IF;
  RETURN jsonb_build_object('eventId',previous.id,'state',previous.action,
    'replayed',true,'QAOnly',true);
 END IF;
 SELECT e.action INTO last_action FROM public.qa_leave_exception_events e
 WHERE e.tenant_id=p_org AND e.case_id=p_case ORDER BY e.id DESC LIMIT 1;
 IF last_action='CLOSE_WITHOUT_CHANGE' THEN RAISE EXCEPTION 'CASE_ALREADY_CLOSED'; END IF;
 INSERT INTO public.qa_leave_exception_events(tenant_id,case_id,actor_id,action,note,idempotency_key)
 VALUES(p_org,p_case,p_actor,p_action,btrim(p_note),p_idempotency) RETURNING id INTO new_id;
 RETURN jsonb_build_object('eventId',new_id,'state',p_action,
   'balancesUnchanged',true,'payrollUnchanged',true,'QAOnly',true,'replayed',false);
END $function$

-- qa_leave_full_day_capture(uuid,uuid,uuid)
CREATE OR REPLACE FUNCTION public.qa_leave_full_day_capture(p_org uuid, p_shift uuid, p_actor uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
DECLARE
 sh public.tt_shifts_scheduled%rowtype;
 v_emp_user uuid; v_zone text;v_local_day date;
 v_leave_id uuid;v_leave_start date;v_leave_end date;v_excluded jsonb;
 v_leave_count int;v_sessions jsonb;v_punches jsonb;v_alerts jsonb;
 v_presence tstzmultirange:='{}'::tstzmultirange;
 v_open int:=0;v_accepted int:=0;v_pending int:=0;v_competing int:=0;
 v_sess record;v_result jsonb;v_source jsonb;v_hash text;v_receipt uuid;
BEGIN
 IF p_org IS NULL OR p_shift IS NULL OR p_actor IS NULL
 THEN RAISE EXCEPTION 'INVALID_FULL_DAY_CAPTURE'; END IF;
 IF NOT EXISTS(
   SELECT 1 FROM public.organizations o
   JOIN public.organization_memberships m ON m.organization_id=o.id
   JOIN public.profiles p ON p.id=m.user_id
   WHERE o.id=p_org AND o.active AND m.user_id=p_actor AND m.active
    AND m.role IN ('owner','admin') AND p.status::text='active' AND p.deleted_at IS NULL
 ) OR NOT COALESCE(codezero_private.company_member_access_allowed(p_org,p_actor),false)
 THEN RAISE EXCEPTION 'FORBIDDEN'; END IF;

 SELECT * INTO sh FROM public.tt_shifts_scheduled s
 WHERE s.organization_id=p_org AND s.id=p_shift FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'SHIFT_NOT_FOUND'; END IF;
 SELECT e.user_id,coalesce(e.timezone,b.timezone,settings.default_timezone)
 INTO v_emp_user,v_zone
 FROM public.tt_employees e
 LEFT JOIN public.tt_branches b ON b.organization_id=e.organization_id AND b.id=e.branch_id
 LEFT JOIN public.tt_organization_settings settings ON settings.organization_id=e.organization_id
 WHERE e.organization_id=p_org AND e.id=sh.employee_id;
 IF v_zone IS NULL THEN RAISE EXCEPTION 'EMPLOYEE_TIMEZONE_MISSING'; END IF;
 IF v_emp_user IS NULL OR v_emp_user=p_actor THEN RAISE EXCEPTION 'SELF_CAPTURE_NOT_ALLOWED'; END IF;
 IF sh.end_utc>now() THEN RAISE EXCEPTION 'SHIFT_NOT_FINISHED'; END IF;
 v_local_day:=(sh.start_utc AT TIME ZONE v_zone)::date;
 IF sh.end_utc<=sh.start_utc OR sh.end_utc-sh.start_utc>interval '24 hours'
 THEN RAISE EXCEPTION 'SHIFT_SPAN_NOT_SUPPORTED'; END IF;
 SELECT count(*),(array_agg(r.id ORDER BY r.id))[1],
   (array_agg(r.start_date ORDER BY r.id))[1],
   (array_agg(r.end_date ORDER BY r.id))[1],
   (array_agg(r.excluded_dates_breakdown ORDER BY r.id))[1]
 INTO v_leave_count,v_leave_id,v_leave_start,v_leave_end,v_excluded
 FROM public.leave_requests r
 WHERE r.tenant_id=p_org AND r.employee_id=sh.employee_id
   AND r.status='APPROVED'
   AND r.start_day_portion='FULL_DAY' AND r.end_day_portion='FULL_DAY'
   AND r.requested_hours_per_day IS NULL
   AND v_local_day BETWEEN r.start_date AND r.end_date
   AND NOT EXISTS(SELECT 1 FROM jsonb_array_elements(r.excluded_dates_breakdown) x(value)
      WHERE x.value->>'date'=v_local_day::text);
 IF v_leave_count=0 THEN RAISE EXCEPTION 'APPROVED_FULL_DAY_LEAVE_REQUIRED'; END IF;

 SELECT count(*) INTO v_competing
 FROM public.leave_requests r WHERE r.tenant_id=p_org
  AND r.employee_id=sh.employee_id AND r.status='APPROVED'
  AND r.id IS DISTINCT FROM v_leave_id
  AND r.start_date<=v_local_day AND r.end_date>=v_local_day;
 SELECT count(*) INTO v_pending FROM public.leave_shift_change_alerts alert
 WHERE alert.tenant_id=p_org AND alert.shift_id=p_shift
   AND NOT EXISTS(SELECT 1 FROM public.leave_shift_change_reviews review
     WHERE review.tenant_id=alert.tenant_id AND review.alert_id=alert.id);

 SELECT coalesce(jsonb_agg(jsonb_build_object('id',a.id,'type',a.change_type,
  'old',a.old_shift,'new',a.new_shift,'createdAt',a.created_at)
   ORDER BY a.event_seq),'[]'::jsonb) INTO v_alerts
 FROM public.leave_shift_change_alerts a
 WHERE a.tenant_id=p_org AND a.shift_id=p_shift;

 SELECT coalesce(jsonb_agg(jsonb_build_object('id',p.id,'type',p.punch_type,
   'at',p.recorded_at_utc,'verdict',p.verdict)
   ORDER BY p.recorded_at_utc,p.id),'[]'::jsonb),
   count(*) FILTER (WHERE p.verdict='ACCEPTED')
 INTO v_punches,v_accepted
 FROM public.tt_time_punches_raw p
 WHERE p.organization_id=p_org AND p.employee_id=sh.employee_id
   AND p.recorded_at_utc>=sh.start_utc AND p.recorded_at_utc<sh.end_utc;
 SELECT COALESCE(jsonb_agg(jsonb_build_object(
    'id',w.id,'start',w.clock_in_utc,'end',w.clock_out_utc,
    'state',w.state,'linkedShift',w.scheduled_shift_id,'revision',w.revision)
    ORDER BY w.id),'[]'::jsonb) INTO v_sessions
 FROM public.tt_work_sessions w
 WHERE w.organization_id=p_org AND w.employee_id=sh.employee_id
  AND w.clock_in_utc IS NOT NULL AND w.clock_in_utc<sh.end_utc
  AND (w.clock_out_utc IS NULL OR w.clock_out_utc>sh.start_utc);
 FOR v_sess IN SELECT w.clock_in_utc,w.clock_out_utc,w.state
 FROM public.tt_work_sessions w
 WHERE w.organization_id=p_org AND w.employee_id=sh.employee_id
  AND w.clock_in_utc IS NOT NULL AND w.clock_in_utc<sh.end_utc
  AND (w.clock_out_utc IS NULL OR w.clock_out_utc>sh.start_utc)
 ORDER BY w.id FOR SHARE LOOP
   IF v_sess.clock_out_utc IS NULL OR v_sess.state::text NOT IN ('COMPLETED','AUTO_CLOSED_ANOMALY')
   THEN v_open:=v_open+1;END IF;
   v_presence:=v_presence+tstzmultirange(
     tstzrange(v_sess.clock_in_utc,
       coalesce(v_sess.clock_out_utc,least(now(),sh.end_utc)),'[)'));
 END LOOP;
 v_result:=public.qa_leave_full_day_classify(
   sh.start_utc,sh.end_utc,v_zone,v_leave_start,v_leave_end,v_excluded,
   sh.expected_break_minutes,v_presence,v_open,v_accepted,v_pending,v_competing
 );
 v_source:=jsonb_build_object(
  'version','qa-full-day-reconciliation-v1','shiftId',sh.id,
  'organizationId',p_org,'employeeId',sh.employee_id,
  'shift',jsonb_build_object('start',sh.start_utc,'end',sh.end_utc,
    'breakMinutes',sh.expected_break_minutes,'status',sh.status),
  'timezone',v_zone,'leaveId',v_leave_id,'leaveStart',v_leave_start,
  'leaveEnd',v_leave_end,'excludedDates',v_excluded,
  'approvedFullDayRequestCount',v_leave_count,
  'otherApprovedRequestCount',v_competing,
  'sessions',v_sessions,'punches',v_punches,'shiftAlerts',v_alerts,
  'assessment',v_result
 );
 v_hash:=md5(v_source::text);
 SELECT id INTO v_receipt FROM public.qa_leave_full_day_reconciliation_runs
 WHERE tenant_id=p_org AND shift_id=p_shift AND source_hash=v_hash;
 IF FOUND THEN
   RETURN jsonb_build_object('receiptId',v_receipt,'state',v_result->>'state',
     'flags',v_result->'flags','replayed',true,'QAOnly',true,
     'needsHumanReview',true);
 END IF;
 INSERT INTO public.qa_leave_full_day_reconciliation_runs(
  tenant_id,shift_id,employee_id,source_hash,state,scheduled_minutes,
  approved_leave_minutes,presence_minutes,accepted_punch_count,flags,
  evidence,captured_by_actor_id)
 VALUES(p_org,p_shift,sh.employee_id,v_hash,v_result->>'state',
  (v_result->>'scheduledMinutes')::int,
  (v_result->>'approvedLeaveMinutes')::int,
  (v_result->>'presenceMinutes')::int,v_accepted,
  v_result->'flags',v_source,p_actor) RETURNING id INTO v_receipt;
 RETURN jsonb_build_object('receiptId',v_receipt,'state',v_result->>'state',
   'flags',v_result->'flags','replayed',false,'QAOnly',true,
   'needsHumanReview',true,'payrollUnaffected',true,'leaveLedgerUnaffected',true,
   'scheduledMinutes',v_result->'scheduledMinutes',
   'approvedLeaveMinutes',v_result->'approvedLeaveMinutes',
   'presenceMinutes',v_result->'presenceMinutes');
END $function$

-- qa_leave_full_day_classify(timestamp with time zone,timestamp with time zone,text,date,date,jsonb,integer,tstzmultirange,integer,integer,integer,integer)
CREATE OR REPLACE FUNCTION public.qa_leave_full_day_classify(p_start_utc timestamp with time zone, p_end_utc timestamp with time zone, p_timezone text, p_leave_start date, p_leave_end date, p_excluded jsonb, p_expected_break_minutes integer, p_presence tstzmultirange, p_open_session_count integer, p_accepted_punch_count integer, p_pending_change_count integer, p_competing_leave_count integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
DECLARE
 v_local_start date; v_local_end date;
 v_duration numeric;v_scheduled int;v_presence int;v_flags jsonb:='[]'::jsonb;
 v_span tstzmultirange;v_inside tstzmultirange;v_leave int;
BEGIN
 IF p_start_utc IS NULL OR p_end_utc IS NULL OR p_timezone IS NULL
   OR p_leave_start IS NULL OR p_leave_end IS NULL
   OR p_excluded IS NULL OR jsonb_typeof(p_excluded)<>'array'
   OR p_expected_break_minutes IS NULL OR p_expected_break_minutes<0
   OR p_presence IS NULL OR p_open_session_count IS NULL OR p_open_session_count<0
   OR p_accepted_punch_count IS NULL OR p_accepted_punch_count<0
   OR p_pending_change_count IS NULL OR p_pending_change_count<0
   OR p_competing_leave_count IS NULL OR p_competing_leave_count<0
   OR p_end_utc<=p_start_utc OR p_end_utc-p_start_utc>interval '24 hours'
   OR NOT EXISTS(SELECT 1 FROM pg_catalog.pg_timezone_names WHERE name=p_timezone)
 THEN RAISE EXCEPTION 'INVALID_FULL_DAY_RECONCILIATION_INPUT'; END IF;
 v_duration:=EXTRACT(EPOCH FROM p_end_utc-p_start_utc)/60;
 IF v_duration<>round(v_duration) THEN RAISE EXCEPTION 'SHIFT_NOT_MINUTE_ALIGNED'; END IF;
 v_scheduled:=v_duration::integer;
 v_local_start:=(p_start_utc AT TIME ZONE p_timezone)::date;
 v_local_end:=(p_end_utc AT TIME ZONE p_timezone)::date;
 v_span:=tstzmultirange(tstzrange(p_start_utc,p_end_utc,'[)'));
 v_inside:=p_presence*v_span;
 SELECT COALESCE(sum(EXTRACT(EPOCH FROM upper(x)-lower(x))/60),0)::integer
   INTO v_presence FROM unnest(v_inside) x;
 IF v_local_start NOT BETWEEN p_leave_start AND p_leave_end
    OR EXISTS(SELECT 1 FROM jsonb_array_elements(p_excluded) x(value)
       WHERE x.value->>'date'=v_local_start::text)
 THEN v_flags:=v_flags||jsonb_build_array('NOT_COVERED_BY_FULL_DAY_LEAVE'); END IF;
 IF p_end_utc>now() THEN v_flags:=v_flags||jsonb_build_array('SHIFT_NOT_FINISHED'); END IF;
 IF p_expected_break_minutes>0 THEN v_flags:=v_flags||jsonb_build_array('BREAK_WINDOW_NOT_RECONCILED'); END IF;
 IF v_presence>0 THEN v_flags:=v_flags||jsonb_build_array('WORK_DURING_APPROVED_LEAVE'); END IF;
 IF p_open_session_count>0 THEN v_flags:=v_flags||jsonb_build_array('OPEN_ATTENDANCE_SESSION'); END IF;
 IF p_accepted_punch_count>0 THEN v_flags:=v_flags||jsonb_build_array('ACCEPTED_PUNCH_REQUIRES_REVIEW'); END IF;
 IF p_pending_change_count>0 THEN v_flags:=v_flags||jsonb_build_array('SHIFT_CHANGE_NOT_REVIEWED'); END IF;
 IF p_competing_leave_count>0 THEN v_flags:=v_flags||jsonb_build_array('COMPETING_APPROVED_LEAVE'); END IF;
 v_leave:=CASE WHEN v_flags ? 'NOT_COVERED_BY_FULL_DAY_LEAVE' THEN 0 ELSE v_scheduled END;
 RETURN jsonb_build_object(
  'state',CASE WHEN jsonb_array_length(v_flags)=0 THEN 'EVIDENCE_CLEAR' ELSE 'REQUIRES_REVIEW' END,
  'flags',v_flags,'scheduledMinutes',v_scheduled,
  'approvedLeaveMinutes',v_leave,'presenceMinutes',v_presence,
  'acceptedPunchCount',p_accepted_punch_count,'openSessionCount',p_open_session_count,
  'localShiftStartDate',v_local_start,'crossesLocalMidnight',v_local_start<>v_local_end,
  'isEvidenceOnly',true,'payableMinutesCalculated',false,
  'needsHumanReview',true
 );
END $function$

