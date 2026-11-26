-- Read-only QA audit. Run only on garciloga-qa (lfbviwinvgcydgcpfezp).
-- Existing commercial_plan_catalog uses legacy keys; never UPDATE them for v2.
select plan_key,label,audience,proposed_annual_monthly_mxn,proposed_monthly_mxn,min_seats,status
from public.commercial_plan_catalog order by plan_key;
select plan_key,array_agg(entitlement_key order by entitlement_key) as entitlement_keys
from public.commercial_plan_entitlements group by plan_key order by plan_key;
select to_regclass('public.commercial_plan_test_orders') as legacy_test_orders,
       to_regclass('public.commercial_plan_test_events') as legacy_test_events,
       to_regclass('public.organization_contracts') as contracts;
-- No changes, no real customer identifiers, no provider secrets.
