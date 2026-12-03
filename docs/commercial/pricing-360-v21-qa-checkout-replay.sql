-- QA ONLY: allow locking a previously bound order for exact idempotent replay.
begin;
alter policy v21_checkout_bind on public.commercial_pricing_v21_qa_orders using (not livemode and not grants_entitlements and status in ('reserved','session_bound'));
commit;