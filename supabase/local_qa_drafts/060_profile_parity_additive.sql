-- GARCILOGA LOCAL QA ONLY: exact named Docker runner applies this file.
-- Add four missing profile metadata columns. No updates, deletes, inserts or production migrations.
BEGIN;
SET LOCAL garciloga.profile_parity_guard = 'garciloga-codezero-workspace-sandbox';

DO $preflight$
DECLARE v_missing integer;
BEGIN
 IF current_setting('garciloga.profile_parity_guard',true) IS DISTINCT FROM
     'garciloga-codezero-workspace-sandbox'
    OR current_database()<>'postgres'
    OR to_regclass('auth.users') IS NULL
    OR to_regclass('public.profiles') IS NULL
    OR to_regclass('public.usage_monthly') IS NULL
    OR NOT (SELECT relrowsecurity FROM pg_catalog.pg_class WHERE oid='public.profiles'::regclass)
    OR NOT EXISTS (SELECT 1 FROM pg_catalog.pg_trigger t WHERE
      t.tgrelid='auth.users'::regclass AND t.tgname='on_auth_user_created' AND NOT t.tgisinternal)
    OR NOT EXISTS (SELECT 1 FROM auth.users)
    OR NOT EXISTS (SELECT 1 FROM public.profiles p JOIN auth.users u ON u.id=p.id)
    OR NOT EXISTS (SELECT 1 FROM public.usage_monthly)
    OR has_table_privilege('anon','public.profiles','SELECT')
    OR has_column_privilege('authenticated','public.profiles','role','UPDATE')
    OR has_column_privilege('authenticated','public.profiles','plan_name','UPDATE')
    OR has_column_privilege('authenticated','public.profiles','status','UPDATE')
    OR has_column_privilege('authenticated','public.profiles','stripe_customer_id','UPDATE')
    OR has_column_privilege('authenticated','public.profiles','stripe_subscription_id','UPDATE')
 THEN RAISE EXCEPTION 'LOCAL_PROFILE_PARITY_PREFLIGHT_FAILED'; END IF;

 SELECT count(*) INTO v_missing
 FROM (VALUES ('avatar_version'),('billing_status'),
   ('learning_position_key'),('stripe_cancel_at_period_end')) AS target(col)
 WHERE NOT EXISTS (
  SELECT 1 FROM pg_catalog.pg_attribute a
  WHERE a.attrelid='public.profiles'::regclass
    AND a.attname=target.col AND a.attnum>0 AND NOT a.attisdropped
 );
 IF v_missing<>4 THEN RAISE EXCEPTION 'LOCAL_PROFILE_PARITY_SCHEMA_DRIFT'; END IF;
END
$preflight$;

ALTER TABLE public.profiles
  ADD COLUMN avatar_version uuid,
  ADD COLUMN billing_status text,
  ADD COLUMN learning_position_key text,
  ADD COLUMN stripe_cancel_at_period_end boolean NOT NULL DEFAULT false;

DO $postflight$
BEGIN
 IF (SELECT count(*) FROM pg_catalog.pg_attribute a WHERE
      a.attrelid='public.profiles'::regclass AND a.attnum>0 AND NOT a.attisdropped
      AND ((a.attname='avatar_version' AND format_type(a.atttypid,a.atttypmod)='uuid')
       OR (a.attname='billing_status' AND format_type(a.atttypid,a.atttypmod)='text')
       OR (a.attname='learning_position_key' AND format_type(a.atttypid,a.atttypmod)='text')
       OR (a.attname='stripe_cancel_at_period_end' AND format_type(a.atttypid,a.atttypmod)='boolean'))
    )<>4
    OR NOT (SELECT relrowsecurity FROM pg_catalog.pg_class WHERE oid='public.profiles'::regclass)
    OR has_table_privilege('anon','public.profiles','SELECT')
    OR NOT has_column_privilege('authenticated','public.profiles','full_name','UPDATE')
    OR NOT has_column_privilege('authenticated','public.profiles','avatar_version','SELECT')
    OR NOT has_column_privilege('authenticated','public.profiles','billing_status','SELECT')
    OR has_column_privilege('authenticated','public.profiles','avatar_version','UPDATE')
    OR has_column_privilege('authenticated','public.profiles','billing_status','UPDATE')
    OR has_column_privilege('authenticated','public.profiles','learning_position_key','UPDATE')
    OR has_column_privilege('authenticated','public.profiles','stripe_cancel_at_period_end','UPDATE')
    OR NOT EXISTS (SELECT 1 FROM public.profiles p JOIN auth.users u ON u.id=p.id
                   WHERE nullif(btrim(p.full_name),'') IS NOT NULL AND p.status='active')
 THEN RAISE EXCEPTION 'LOCAL_PROFILE_PARITY_POSTFLIGHT_FAILED'; END IF;
END
$postflight$;

NOTIFY pgrst, 'reload schema';
COMMIT;
