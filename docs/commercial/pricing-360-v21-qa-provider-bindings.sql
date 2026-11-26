-- QA ONLY: garciloga-qa (lfbviwinvgcydgcpfezp). Provider readback evidence; not payment authorization.
begin;
create table public.commercial_pricing_v21_qa_provider_bindings (
 catalog_version text not null check(catalog_version='2026-11-26-v2.1'),
 plan_key text not null,
 billing_interval text not null,
 unit_amount_cents integer not null,
 stripe_price_id text not null unique check(stripe_price_id ~ '^price_[A-Za-z0-9]+$'),
 stripe_product_id text not null check(stripe_product_id ~ '^prod_[A-Za-z0-9]+$'),
 currency text not null default 'mxn' check(currency='mxn'),
 tax_code text not null default 'txcd_10103001' check(tax_code='txcd_10103001'),
 tax_behavior text not null default 'exclusive' check(tax_behavior='exclusive'),
 stripe_account text not null default 'acct_1UNXye2M1CexOW4y' check(stripe_account='acct_1UNXye2M1CexOW4y'),
 livemode boolean not null default false check(not livemode),
 checkout_enabled boolean not null default false check(not checkout_enabled),
 grants_entitlements boolean not null default false check(not grants_entitlements),
 evidence_date date not null default '2026-11-26' check(evidence_date='2026-11-26'),
 primary key(catalog_version,plan_key,billing_interval),
 foreign key(catalog_version,plan_key,billing_interval,unit_amount_cents) references public.commercial_pricing_v21_qa_prices(catalog_version,plan_key,billing_interval,unit_amount_cents),
 check(stripe_product_id=case plan_key when 'essential' then 'prod_GCV21Essential' when 'professional' then 'prod_GCV21Professional' when '360' then 'prod_GCV21360' else '' end)
);
alter table public.commercial_pricing_v21_qa_provider_bindings enable row level security;
revoke all on public.commercial_pricing_v21_qa_provider_bindings from public,anon,authenticated,service_role;
grant select on public.commercial_pricing_v21_qa_provider_bindings to service_role;
insert into public.commercial_pricing_v21_qa_provider_bindings(catalog_version,plan_key,billing_interval,unit_amount_cents,stripe_price_id,stripe_product_id) values
('2026-11-26-v2.1','essential','month',5900,'price_1UfyKc2M1CexOW4yQfOxQgon','prod_GCV21Essential'),
('2026-11-26-v2.1','essential','year',56640,'price_1UfyKi2M1CexOW4yHBKoAey3','prod_GCV21Essential'),
('2026-11-26-v2.1','professional','month',9900,'price_1UfyKk2M1CexOW4y6WvI6SMC','prod_GCV21Professional'),
('2026-11-26-v2.1','professional','year',95040,'price_1UfyKm2M1CexOW4ytbM1xEOD','prod_GCV21Professional'),
('2026-11-26-v2.1','360','month',14900,'price_1UfyKo2M1CexOW4yCs41qTBP','prod_GCV21360'),
('2026-11-26-v2.1','360','year',143040,'price_1UfyKq2M1CexOW4yxrm7K9KL','prod_GCV21360');
do $$ begin
 if (select count(*) from public.commercial_pricing_v21_qa_provider_bindings)<>6 or (select count(distinct stripe_product_id) from public.commercial_pricing_v21_qa_provider_bindings)<>3 or exists(select 1 from public.commercial_pricing_v21_qa_prices where checkout_enabled or provider_verified or livemode) then raise exception 'QA_PROVIDER_BINDING_FAILED'; end if;
end $$;
commit;