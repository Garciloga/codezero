BEGIN;
SET LOCAL ROLE authenticated;
DO $deny_authenticated$
DECLARE blocked boolean:=false;
BEGIN
 BEGIN PERFORM public.accept_company_invitation(
  '00000000-0000-4000-8000-000000000001',
  '00000000-0000-4000-8000-000000000002','nobody@example.test','Test');
 EXCEPTION WHEN insufficient_privilege THEN blocked:=true;
 END;
 IF NOT blocked THEN RAISE EXCEPTION 'AUTH_USER_EXECUTE_ALLOWED';END IF;
END $deny_authenticated$;
RESET ROLE;
SET LOCAL ROLE anon;
DO $deny_anon$
DECLARE blocked boolean:=false;
BEGIN
 BEGIN PERFORM public.accept_company_invitation(
  '00000000-0000-4000-8000-000000000001',
  '00000000-0000-4000-8000-000000000002','nobody@example.test','Test');
 EXCEPTION WHEN insufficient_privilege THEN blocked:=true;
 END;
 IF NOT blocked THEN RAISE EXCEPTION 'ANON_EXECUTE_ALLOWED';END IF;
END $deny_anon$;
RESET ROLE;
ROLLBACK;
SELECT 'PASS: anonymous and authenticated roles cannot execute company acceptance' AS result;