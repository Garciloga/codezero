-- QA only: rollback all test mutations.
do $$
declare n integer:=0;
begin
 if (select count(*) from public.commercial_pricing_v21_qa_provider_bindings)<>6 then raise exception 'COUNT'; end if; n:=n+1;
 if (select count(distinct stripe_product_id) from public.commercial_pricing_v21_qa_provider_bindings)<>3 then raise exception 'PRODUCTS'; end if; n:=n+1;
 if exists(select 1 from (values ('2026-11-26-v2.1','essential','month',5900,'price_1UfyKc2M1CexOW4yQfOxQgon','prod_GCV21Essential'),
('2026-11-26-v2.1','essential','year',56640,'price_1UfyKi2M1CexOW4yHBKoAey3','prod_GCV21Essential'),
('2026-11-26-v2.1','professional','month',9900,'price_1UfyKk2M1CexOW4y6WvI6SMC','prod_GCV21Professional'),
('2026-11-26-v2.1','professional','year',95040,'price_1UfyKm2M1CexOW4ytbM1xEOD','prod_GCV21Professional'),
('2026-11-26-v2.1','360','month',14900,'price_1UfyKo2M1CexOW4yCs41qTBP','prod_GCV21360'),
('2026-11-26-v2.1','360','year',143040,'price_1UfyKq2M1CexOW4yxrm7K9KL','prod_GCV21360')) as e(v,p,i,a,s,t) left join public.commercial_pricing_v21_qa_provider_bindings b on (b.catalog_version,b.plan_key,b.billing_interval)=(e.v,e.p,e.i) where (b.unit_amount_cents,b.stripe_price_id,b.stripe_product_id) is distinct from (e.a,e.s,e.t)) then raise exception 'EXACT_BINDINGS'; end if; n:=n+1;
 if not (select relrowsecurity from pg_class where oid='public.commercial_pricing_v21_qa_provider_bindings'::regclass) then raise exception 'RLS'; end if; n:=n+1;
 if exists(select 1 from unnest(array['anon','authenticated']) r where has_table_privilege(r,'public.commercial_pricing_v21_qa_provider_bindings','SELECT,INSERT,UPDATE,DELETE,TRUNCATE')) then raise exception 'APP_PRIVILEGE'; end if; n:=n+1;
 if not has_table_privilege('service_role','public.commercial_pricing_v21_qa_provider_bindings','SELECT') or has_table_privilege('service_role','public.commercial_pricing_v21_qa_provider_bindings','INSERT,UPDATE,DELETE,TRUNCATE') then raise exception 'SERVICE_PRIVILEGE'; end if; n:=n+1;
 begin update public.commercial_pricing_v21_qa_provider_bindings set unit_amount_cents=1 where plan_key='essential' and billing_interval='month'; raise exception 'WRONG_AMOUNT_ALLOWED'; exception when foreign_key_violation then null; end; n:=n+1;
 begin update public.commercial_pricing_v21_qa_provider_bindings set livemode=true where plan_key='essential'; raise exception 'LIVE_ALLOWED'; exception when check_violation then null; end; n:=n+1;
 begin update public.commercial_pricing_v21_qa_provider_bindings set checkout_enabled=true where plan_key='essential'; raise exception 'CHECKOUT_ALLOWED'; exception when check_violation then null; end; n:=n+1;
 begin update public.commercial_pricing_v21_qa_provider_bindings set grants_entitlements=true where plan_key='essential'; raise exception 'GRANTS_ALLOWED'; exception when check_violation then null; end; n:=n+1;
 begin update public.commercial_pricing_v21_qa_provider_bindings set stripe_price_id='price_1UfyKc2M1CexOW4yQfOxQgon' where plan_key='professional' and billing_interval='month'; raise exception 'DUPLICATE_ALLOWED'; exception when unique_violation then null; end; n:=n+1;
 begin update public.commercial_pricing_v21_qa_provider_bindings set stripe_product_id='prod_GCV21Professional' where plan_key='essential'; raise exception 'WRONG_PRODUCT_ALLOWED'; exception when check_violation then null; end; n:=n+1;
 if exists(select 1 from public.commercial_pricing_v21_qa_prices where provider_verified or checkout_enabled or livemode) or exists(select 1 from public.commercial_pricing_v21_qa_provider_bindings where checkout_enabled or grants_entitlements or livemode) then raise exception 'GATES_CHANGED'; end if; n:=n+1;
 if n<>13 then raise exception 'CERT_COUNT'; end if;
end $$;
select 'CERT_RESULT pass=13 fail=0' as certification;