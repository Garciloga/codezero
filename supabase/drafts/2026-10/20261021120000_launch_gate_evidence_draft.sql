-- DRAFT · Plataforma y lanzamiento (F10–F14): append-only ledger of release gate evidence per SHA.
-- Not in supabase/migrations: apply only in QA first, then production, with owner authorization.
-- Written by `npm run launch:gate -- --publish` (service role) and read by /internal/launch
-- after server-side engineering.view checks. Clients never read or write it directly.
CREATE TABLE IF NOT EXISTS public.launch_gate_evidence (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 gate_id text NOT NULL CHECK (gate_id ~ '^F1[0-4]-[A-Z0-9-]{3,40}$'),
 sha text NOT NULL CHECK (sha ~ '^[0-9a-f]{40}$'),
 status text NOT NULL CHECK (status IN ('pass','fail','blocked','skipped')),
 recorded_at timestamptz NOT NULL,
 source text NOT NULL CHECK (length(trim(source)) BETWEEN 1 AND 300),
 passed integer NULL CHECK (passed IS NULL OR passed >= 0),
 total integer NULL CHECK (total IS NULL OR total >= 0),
 reviewer text NULL CHECK (reviewer IS NULL OR length(trim(reviewer)) BETWEEN 2 AND 120),
 artifact_sha256 text NULL CHECK (artifact_sha256 IS NULL OR artifact_sha256 ~ '^[0-9a-f]{64}$'),
 note text NULL CHECK (note IS NULL OR length(note) <= 500),
 published_at timestamptz NOT NULL DEFAULT now(),
 CONSTRAINT launch_gate_counts CHECK (passed IS NULL OR total IS NULL OR passed <= total),
 CONSTRAINT launch_gate_record_once UNIQUE NULLS NOT DISTINCT (sha, gate_id, recorded_at, artifact_sha256)
);
CREATE INDEX IF NOT EXISTS launch_gate_evidence_sha_idx ON public.launch_gate_evidence (sha, gate_id, recorded_at DESC);

-- Evidence is history: corrections are new records, never edits or deletions.
CREATE OR REPLACE FUNCTION public.launch_gate_evidence_append_only()
RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
 RAISE EXCEPTION 'LAUNCH_EVIDENCE_APPEND_ONLY' USING ERRCODE = '42501';
END $$;
DROP TRIGGER IF EXISTS launch_gate_evidence_no_change ON public.launch_gate_evidence;
CREATE TRIGGER launch_gate_evidence_no_change BEFORE UPDATE OR DELETE ON public.launch_gate_evidence
 FOR EACH ROW EXECUTE FUNCTION public.launch_gate_evidence_append_only();
-- Row triggers do not fire on TRUNCATE; block it explicitly.
DROP TRIGGER IF EXISTS launch_gate_evidence_no_truncate ON public.launch_gate_evidence;
CREATE TRIGGER launch_gate_evidence_no_truncate BEFORE TRUNCATE ON public.launch_gate_evidence
 FOR EACH STATEMENT EXECUTE FUNCTION public.launch_gate_evidence_append_only();
REVOKE ALL ON FUNCTION public.launch_gate_evidence_append_only() FROM PUBLIC, anon, authenticated;

ALTER TABLE public.launch_gate_evidence ENABLE ROW LEVEL SECURITY;
-- Supabase default privileges grant ALL on new public objects, service_role included: reset first.
REVOKE ALL ON public.launch_gate_evidence FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT, INSERT ON public.launch_gate_evidence TO service_role;
REVOKE ALL ON SEQUENCE public.launch_gate_evidence_id_seq FROM PUBLIC, anon, authenticated, service_role;
GRANT USAGE ON SEQUENCE public.launch_gate_evidence_id_seq TO service_role;
DROP POLICY IF EXISTS "No client access to launch evidence" ON public.launch_gate_evidence;
CREATE POLICY "No client access to launch evidence" ON public.launch_gate_evidence
 FOR ALL TO anon, authenticated USING (false) WITH CHECK (false);
