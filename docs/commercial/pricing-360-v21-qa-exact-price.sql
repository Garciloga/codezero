-- QA ONLY: garciloga-qa (lfbviwinvgcydgcpfezp).
-- Exact snapshot price constraint; no grants or existing-contract changes.
begin;
alter table public.commercial_pricing_v21_qa_prices
 add constraint commercial_pricing_v21_qa_exact_sku unique(catalog_version,plan_key,billing_interval,unit_amount_cents);
alter table public.commercial_pricing_v21_qa_orders
 add constraint commercial_pricing_v21_qa_order_exact_price
 foreign key(catalog_version,plan_key,billing_interval,unit_amount_cents)
 references public.commercial_pricing_v21_qa_prices(catalog_version,plan_key,billing_interval,unit_amount_cents);
commit;
