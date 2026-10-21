-- Issue #137: transactional claim/finish for Stripe webhook events.
-- Mirrors the functions already installed in garciloga-qa. The webhook route falls
-- back to direct table writes while a database does not have these functions yet.
ALTER TABLE public.stripe_webhook_events ADD COLUMN IF NOT EXISTS claim_token uuid;

CREATE OR REPLACE FUNCTION public.stripe_claim_webhook_event(p_event_id text, p_event_type text, p_claim uuid)
RETURNS text LANGUAGE plpgsql SET search_path = ''
AS $$
DECLARE claimed text; prior_status text; prior_type text;
BEGIN
 IF p_event_id IS NULL OR p_event_id !~ '^evt_[A-Za-z0-9_]{4,200}$'
    OR p_event_type IS NULL OR length(p_event_type)>160
    OR p_event_type !~ '^[A-Za-z0-9._]+$' OR p_claim IS NULL THEN
   RAISE EXCEPTION 'INVALID_STRIPE_CLAIM' USING ERRCODE='22023';
 END IF;
 INSERT INTO public.stripe_webhook_events(event_id,event_type,status,attempts,last_error,processed_at,updated_at,claim_token)
 VALUES (p_event_id,p_event_type,'processing',1,NULL,NULL,now(),p_claim)
 ON CONFLICT(event_id) DO UPDATE
 SET status='processing',attempts=public.stripe_webhook_events.attempts+1,
 last_error=NULL,updated_at=now(),claim_token=EXCLUDED.claim_token
 WHERE public.stripe_webhook_events.event_type=EXCLUDED.event_type
 AND public.stripe_webhook_events.attempts < 20
 AND (public.stripe_webhook_events.status='failed' OR
 (public.stripe_webhook_events.status='processing' AND
 public.stripe_webhook_events.updated_at < now()-interval '5 minutes'))
 RETURNING event_id INTO claimed;
 IF claimed IS NOT NULL THEN RETURN 'claimed'; END IF;
 SELECT status,event_type INTO prior_status,prior_type FROM public.stripe_webhook_events WHERE event_id=p_event_id;
 IF prior_type IS DISTINCT FROM p_event_type THEN RETURN 'busy'; END IF;
 IF prior_status='processed' THEN RETURN 'processed'; END IF;
 RETURN 'busy';
END $$;

CREATE OR REPLACE FUNCTION public.stripe_finish_webhook_event(p_event_id text, p_claim uuid, p_success boolean, p_error text DEFAULT NULL)
RETURNS boolean LANGUAGE plpgsql SET search_path = ''
AS $$
DECLARE updated_id text;
BEGIN
 IF p_event_id IS NULL OR p_claim IS NULL OR p_success IS NULL THEN
  RAISE EXCEPTION 'INVALID_STRIPE_FINISH' USING ERRCODE='22023';
 END IF;
 UPDATE public.stripe_webhook_events SET
  status=CASE WHEN p_success THEN 'processed' ELSE 'failed' END,
  processed_at=CASE WHEN p_success THEN now() ELSE NULL END,
  last_error=CASE WHEN p_success THEN NULL ELSE left(COALESCE(p_error,'Webhook execution failed'),400) END,
  updated_at=now(),claim_token=NULL
 WHERE event_id=p_event_id AND claim_token=p_claim AND status='processing'
 RETURNING event_id INTO updated_id;
 RETURN updated_id IS NOT NULL;
END $$;

REVOKE ALL ON FUNCTION public.stripe_claim_webhook_event(text,text,uuid) FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.stripe_finish_webhook_event(text,uuid,boolean,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.stripe_claim_webhook_event(text,text,uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.stripe_finish_webhook_event(text,uuid,boolean,text) TO service_role;
