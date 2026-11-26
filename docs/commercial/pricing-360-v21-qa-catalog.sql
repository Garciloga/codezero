-- QA ONLY: garciloga-qa / lfbviwinvgcydgcpfezp.
-- Never use this manual migration on production. Does not change old catalogs/contracts.
-- No payment identifiers or entitlements are written.
begin;
create table if not exists public.commercial_pricing_v21_qa_catalog (
 catalog_version text not null check (catalog_version='2026-11-26-v2.1'),
 plan_key text not null check (plan_key in ('free','essential','professional','360','enterprise')),
 label text not null,
 monthly_cents integer not null check (monthly_cents>=0),
 annual_monthly_cents integer not null check (annual_monthly_cents>=0),
 min_seats integer not null,
 max_seats integer,
 custom_quote boolean not null,
 currency text not null default 'mxn' check (currency='mxn'),
 checkout_enabled boolean not null default false check (not checkout_enabled),
 grants_entitlements boolean not null default false check (not grants_entitlements),
 primary key(catalog_version,plan_key),
 check (annual_monthly_cents::bigint*5=monthly_cents::bigint*4),
 check ((plan_key='free' and monthly_cents=0 and min_seats=1 and max_seats=5 and not custom_quote)
 or (plan_key<>'free' and monthly_cents>0 and min_seats=5 and max_seats is null and custom_quote=(plan_key='enterprise')))
);
create table if not exists public.commercial_pricing_v21_qa_prices (
 catalog_version text not null,
 plan_key text not null check (plan_key in ('essential','professional','360')),
 billing_interval text not null check (billing_interval in ('month','year')),
 unit_amount_cents integer not null check (unit_amount_cents>0),
 lookup_key text not null unique,
 currency text not null default 'mxn' check (currency='mxn'),
 tax_behavior text not null default 'exclusive' check (tax_behavior='exclusive'),
 livemode boolean not null default false check (not livemode),
 provider_verified boolean not null default false check (not provider_verified),
 checkout_enabled boolean not null default false check (not checkout_enabled),
 primary key(catalog_version,plan_key,billing_interval),
 foreign key(catalog_version,plan_key) references public.commercial_pricing_v21_qa_catalog(catalog_version,plan_key),
 check (lookup_key='gc_360_v2_1_'||plan_key||'_mxn_'||billing_interval)
);
alter table public.commercial_pricing_v21_qa_catalog enable row level security;
alter table public.commercial_pricing_v21_qa_prices enable row level security;
revoke all on public.commercial_pricing_v21_qa_catalog, public.commercial_pricing_v21_qa_prices from public, anon, authenticated, service_role;
grant select on public.commercial_pricing_v21_qa_catalog, public.commercial_pricing_v21_qa_prices to service_role;
insert into public.commercial_pricing_v21_qa_catalog(catalog_version,plan_key,label,monthly_cents,annual_monthly_cents,min_seats,max_seats,custom_quote) values
('2026-11-26-v2.1','free','Garciloga Free',0,0,1,5,false),
('2026-11-26-v2.1','essential','Garciloga Essential',5900,4720,5,null,false),
('2026-11-26-v2.1','professional','Garciloga Professional',9900,7920,5,null,false),
('2026-11-26-v2.1','360','Garciloga 360°',14900,11920,5,null,false),
('2026-11-26-v2.1','enterprise','Garciloga Enterprise',19900,15920,5,null,true)
on conflict do nothing;
insert into public.commercial_pricing_v21_qa_prices(catalog_version,plan_key,billing_interval,unit_amount_cents,lookup_key) values
('2026-11-26-v2.1','essential','month',5900,'gc_360_v2_1_essential_mxn_month'),
('2026-11-26-v2.1','essential','year',56640,'gc_360_v2_1_essential_mxn_year'),
('2026-11-26-v2.1','professional','month',9900,'gc_360_v2_1_professional_mxn_month'),
('2026-11-26-v2.1','professional','year',95040,'gc_360_v2_1_professional_mxn_year'),
('2026-11-26-v2.1','360','month',14900,'gc_360_v2_1_360_mxn_month'),
('2026-11-26-v2.1','360','year',143040,'gc_360_v2_1_360_mxn_year')
on conflict do nothing;
do $$
begin
 if (select count(*) from public.commercial_pricing_v21_qa_catalog)<>5 or
    (select count(*) from public.commercial_pricing_v21_qa_prices)<>6 or
    exists(select 1 from (values ('2026-11-26-v2.1','free','Garciloga Free',0,0,1,5,false),
('2026-11-26-v2.1','essential','Garciloga Essential',5900,4720,5,null,false),
('2026-11-26-v2.1','professional','Garciloga Professional',9900,7920,5,null,false),
('2026-11-26-v2.1','360','Garciloga 360°',14900,11920,5,null,false),
('2026-11-26-v2.1','enterprise','Garciloga Enterprise',19900,15920,5,null,true)) e(v,k,l,m,a,n,x,c) left join public.commercial_pricing_v21_qa_catalog p on (p.catalog_version,p.plan_key)=(e.v,e.k) where p.plan_key is null or (p.label,p.monthly_cents,p.annual_monthly_cents,p.min_seats,p.max_seats,p.custom_quote) is distinct from (e.l,e.m,e.a,e.n,e.x,e.c)) or
    exists(select 1 from public.commercial_pricing_v21_qa_prices s join public.commercial_pricing_v21_qa_catalog p using(catalog_version,plan_key) where s.unit_amount_cents<>case s.billing_interval when 'year' then p.annual_monthly_cents*12 else p.monthly_cents end)
 then raise exception 'PRICING_V21_QA_RECONCILIATION_FAILED'; end if;
end $$;
commit;
