-- QA ONLY; read-only, no customer records returned.
select plan_key,monthly_cents,annual_monthly_cents,annual_monthly_cents*12 as annual_total_cents,checkout_enabled,grants_entitlements from public.commercial_pricing_v21_qa_catalog order by monthly_cents;
select plan_key,billing_interval,unit_amount_cents,lookup_key,provider_verified,checkout_enabled from public.commercial_pricing_v21_qa_prices order by plan_key,billing_interval;
select relname,relrowsecurity,
 has_table_privilege('anon',oid,'SELECT') as anon_read,
 has_table_privilege('authenticated',oid,'SELECT') as authenticated_read,
 has_table_privilege('service_role',oid,'SELECT') as server_read,
 has_table_privilege('service_role',oid,'INSERT,UPDATE,DELETE') as server_write
from pg_class where oid in ('public.commercial_pricing_v21_qa_catalog'::regclass,'public.commercial_pricing_v21_qa_prices'::regclass);
