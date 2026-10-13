-- Garciloga 4.0 / F10 — isolated DRAFT only.
-- Apply exclusively to a disposable PostgreSQL/Supabase TEST database.
-- NEVER run against the production Supabase project.
-- This claim replaces unsafe read-then-write and 200-on-processing webhooks.
BEGIN;
CREATE OR REPLACE FUNCTION public.claim_billing_webhook_event(
  p_event_id text,p_event_type text
) RETURNS jsonb
LANGUAGE plpgsql SECURITY INVOKER SET search_path=''
AS $$
DECLARE
 v_event public.stripe_webhook_events%ROWTYPE;
 v_attempt integer;
BEGIN
 IF p_event_id IS NULL OR p_event_id !~ '^evt_[[:alnum:]]+$'
   OR p_event_type IS NULL OR length(p_event_type) NOT BETWEEN 4 AND 90
   THEN RAISE EXCEPTION 'INVALID_WEBHOOK_CLAIM';
 END IF;

 INSERT INTO public.stripe_webhook_events
   (event_id,event_type,status,attempts,processed_at,last_error,updated_at)
 VALUES (p_event_id,p_event_type,'processing',1,null,null,clock_timestamp())
 ON CONFLICT (event_id) DO NOTHING RETURNING attempts INTO v_attempt;
 IF FOUND THEN
  RETURN jsonb_build_object('state','claimed','attempt',v_attempt);
 END IF;

 SELECT * INTO STRICT v_event FROM public.stripe_webhook_events
 WHERE event_id=p_event_id FOR UPDATE;

 IF v_event.event_type<>p_event_type THEN
  RAISE EXCEPTION 'WEBHOOK_TYPE_CONFLICT';
 END IF;
 IF v_event.status='processed' THEN
  RETURN jsonb_build_object('state','processed','attempt',v_event.attempts);
 END IF;
 IF v_event.status='processing'
    AND v_event.updated_at > clock_timestamp()-interval '5 minutes' THEN
  RETURN jsonb_build_object('state','busy','attempt',v_event.attempts);
 END IF;
 UPDATE public.stripe_webhook_events
 SET status='processing',attempts=v_event.attempts+1,
     processed_at=null,last_error=null,updated_at=clock_timestamp()
 WHERE event_id=p_event_id RETURNING attempts INTO v_attempt;
 RETURN jsonb_build_object('state','claimed','attempt',v_attempt);
END;
$$;

REVOKE ALL ON FUNCTION public.claim_billing_webhook_event(text,text)
 FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.claim_billing_webhook_event(text,text)
 TO service_role;
COMMIT;

-- Application must fence completion AND failure with .eq('attempts', attempt).
-- On 'busy', return HTTP 503/Retry-After, NEVER 200 (Stripe should retry).
-- Owner/customer/amount/period still require a Stripe signature and current
-- provider re-fetch before any entitlement can be granted.
-- A production promotion would need a reviewed migration + rollback + QA.
