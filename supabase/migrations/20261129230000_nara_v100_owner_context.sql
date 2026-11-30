-- Owner-only experiment: at most two rows per owner. No raw messages, responses or tenant data.
CREATE TABLE IF NOT EXISTS public.nara_v100_owner_context (
 owner_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
 kind text NOT NULL CHECK (kind IN ('topic','correction')),
 source_url text NOT NULL CHECK (char_length(source_url)<=2048 AND source_url ~ '^https://garciloga[.]com(/[^?#]*)?$'),
 question_key text,
 expires_at timestamptz NOT NULL,
 PRIMARY KEY(owner_id,kind),
 CHECK ((kind='topic' AND question_key IS NULL) OR (kind='correction' AND question_key IS NOT NULL AND question_key ~ '^[a-f0-9]{64}$'))
);
ALTER TABLE public.nara_v100_owner_context ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.nara_v100_owner_context FROM PUBLIC, anon, authenticated;
GRANT SELECT,INSERT,UPDATE,DELETE ON TABLE public.nara_v100_owner_context TO service_role;
CREATE INDEX IF NOT EXISTS nara_v100_owner_context_expiry_idx ON public.nara_v100_owner_context(expires_at);
CREATE OR REPLACE FUNCTION public.nara_v100_purge_owner_context()
RETURNS void LANGUAGE sql SECURITY INVOKER SET search_path=public AS $$
 DELETE FROM public.nara_v100_owner_context WHERE expires_at<=now();
$$;
REVOKE ALL ON FUNCTION public.nara_v100_purge_owner_context() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.nara_v100_purge_owner_context() TO service_role;
-- No implicit extension installation. Enable memory only after verifying daily retention.
DO $retention$
BEGIN
 IF EXISTS(SELECT 1 FROM pg_extension WHERE extname='pg_cron') THEN
  EXECUTE $schedule$SELECT cron.schedule('nara-v100-owner-context-retention','15 0 * * *','SELECT public.nara_v100_purge_owner_context();')$schedule$;
 ELSE
  RAISE NOTICE 'Configure a daily retention job before enabling V100 memory.';
 END IF;
END;
$retention$;
