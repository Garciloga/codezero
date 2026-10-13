-- Garciloga 4.0 proposal — REVIEW-ONLY DRAFT. DO NOT APPLY to production.
-- Must first be reviewed and tested against a disposable Supabase/Postgres project.
-- Supports SINGLE-LEARNER synthetic Faro runs. Realtime multi-role deliberately excluded.
BEGIN;
CREATE TABLE IF NOT EXISTS public.garciloga4_simulation_runs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  learner_id uuid NOT NULL REFERENCES auth.users(id),
  organization_id uuid REFERENCES public.organizations(id),
  scenario_key text NOT NULL CHECK (scenario_key ~ '^[a-z0-9_-]{3,80}$'),
  scenario_version integer NOT NULL CHECK (scenario_version BETWEEN 1 AND 10000),
  seed bigint NOT NULL DEFAULT 1,
  created_at timestamptz NOT NULL DEFAULT now(),
  archived_at timestamptz,
  UNIQUE(id, learner_id)
);
CREATE TABLE IF NOT EXISTS public.garciloga4_simulation_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  simulation_id uuid NOT NULL REFERENCES public.garciloga4_simulation_runs(id) ON DELETE RESTRICT,
  sequence integer NOT NULL CHECK (sequence BETWEEN 0 AND 1000000),
  idempotency_key uuid NOT NULL,
  stage_key text NOT NULL CHECK (length(stage_key) BETWEEN 3 AND 80),
  choice_key text NOT NULL CHECK (length(choice_key) BETWEEN 3 AND 80),
  actor_id uuid NOT NULL REFERENCES auth.users(id),
  actor_role text NOT NULL CHECK (actor_role IN
    ('onboarding','support','workforce','engineering','customer_success','compliance')),
  justification text NOT NULL CHECK (char_length(justification) BETWEEN 120 AND 12000),
  evidence jsonb NOT NULL CHECK (
    jsonb_typeof(evidence)='array' AND jsonb_array_length(evidence) BETWEEN 2 AND 50
    AND pg_column_size(evidence) <= 32768
  ),
  recorded_at timestamptz NOT NULL DEFAULT now(),
  simulated_at timestamptz NOT NULL,
  UNIQUE(simulation_id,sequence),
  UNIQUE(simulation_id,idempotency_key)
);
CREATE INDEX IF NOT EXISTS garciloga4_events_timeline
  ON public.garciloga4_simulation_events(simulation_id,sequence);

-- A client cannot create a completed grade, mutate replay history or forge actor identity.
-- All appends must be validated atomically using trusted Auth user, team membership,
-- stage/option allowlists, monotonic sequence and idempotency on the server.
CREATE OR REPLACE FUNCTION public.garciloga4_no_event_rewrite()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
BEGIN
  RAISE EXCEPTION 'SIMULATION_EVENT_IMMUTABLE';
END $$;
DROP TRIGGER IF EXISTS garciloga4_event_no_rewrite ON public.garciloga4_simulation_events;
CREATE TRIGGER garciloga4_event_no_rewrite
 BEFORE UPDATE OR DELETE ON public.garciloga4_simulation_events
 FOR EACH ROW EXECUTE FUNCTION public.garciloga4_no_event_rewrite();

ALTER TABLE public.garciloga4_simulation_runs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.garciloga4_simulation_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.garciloga4_simulation_runs, public.garciloga4_simulation_events
 FROM PUBLIC,anon,authenticated;
GRANT SELECT ON public.garciloga4_simulation_runs, public.garciloga4_simulation_events
 TO authenticated;
GRANT ALL ON public.garciloga4_simulation_runs, public.garciloga4_simulation_events
 TO service_role;
CREATE POLICY garciloga4_run_self_read ON public.garciloga4_simulation_runs
  FOR SELECT TO authenticated USING (learner_id=(select auth.uid()));
CREATE POLICY garciloga4_event_self_read ON public.garciloga4_simulation_events
  FOR SELECT TO authenticated USING (EXISTS (
    SELECT 1 FROM public.garciloga4_simulation_runs r
    WHERE r.id=simulation_id AND r.learner_id=(select auth.uid())
  ));
COMMIT;

-- NOT RELEASE-READY: owner authorization by session, tenancy checks for organization_id,
-- safe RPC append with row lock and idempotency payload comparison, private role views,
-- fairness under parallel submissions, PII scrubbing, output TTL, rate limits, retention,
-- isolation tests, rollback/migration plan and reviewer sign-off all remain REQUIRED.
-- Role-based war room will require a *separate* per-attendee, RLS-backed projection.
-- Preserve access to progress after subscription expiry; never tie deletion to payments.
