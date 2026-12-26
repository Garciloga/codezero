-- Correct worker-only workshop reminders without broad access to auth.users.
-- The existing application RPC remains SECURITY INVOKER and callable only by service_role.
-- The implementation moves to a non-exposed schema with a pinned search_path.
DO $migration$
DECLARE
  src text;
BEGIN
  IF to_regprocedure('public.workshop_reminders(text,text)') IS NULL THEN
    RAISE EXCEPTION 'WORKSHOP_REMINDERS_SOURCE_MISSING';
  END IF;
  IF to_regprocedure('codezero_private.workshop_reminders_privileged(text,text)') IS NULL THEN
    src := pg_get_functiondef('public.workshop_reminders(text,text)'::regprocedure);
    IF position('CREATE OR REPLACE FUNCTION public.workshop_reminders(' in src) <> 1 THEN
      RAISE EXCEPTION 'WORKSHOP_REMINDERS_SOURCE_UNEXPECTED';
    END IF;
    src := replace(
      src,
      'CREATE OR REPLACE FUNCTION public.workshop_reminders(',
      'CREATE OR REPLACE FUNCTION codezero_private.workshop_reminders_privileged('
    );
    EXECUTE src;
  END IF;
END
$migration$;

ALTER FUNCTION codezero_private.workshop_reminders_privileged(text,text)
  SECURITY DEFINER;
ALTER FUNCTION codezero_private.workshop_reminders_privileged(text,text)
  SET search_path = '';
REVOKE ALL ON FUNCTION codezero_private.workshop_reminders_privileged(text,text)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION codezero_private.workshop_reminders_privileged(text,text)
  TO service_role;

-- Explicitly preserve the public RPC signature for the existing operations worker.
CREATE OR REPLACE FUNCTION public.workshop_reminders(p_sender text, p_app_url text)
RETURNS integer
LANGUAGE sql SECURITY INVOKER SET search_path = ''
AS $rpc$
  SELECT codezero_private.workshop_reminders_privileged(p_sender, p_app_url);
$rpc$;
REVOKE ALL ON FUNCTION public.workshop_reminders(text,text)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.workshop_reminders(text,text)
  TO service_role;

COMMENT ON FUNCTION codezero_private.workshop_reminders_privileged(text,text)
  IS 'Worker-only reminders: reads verified Auth email in a non-exposed SECURITY DEFINER function; public wrapper restricted to service_role.';
