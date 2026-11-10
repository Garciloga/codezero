-- Harkat · trustworthy country and correspondence language for every company.
-- No company or person is geolocated from an email address or assumed country.
-- Targeted campaigns cannot send unless geography and message language match.
begin;

create table if not exists public.harkat_communication_account_locales(
 account_id uuid primary key references public.crm_accounts(id) on delete cascade,
 country_code text not null check(country_code ~ '^[A-Z]{2}$'),
 locale text not null check(locale in ('es','en','pt','fr')),
 source text not null check(source in ('manual','apollo')),
 updated_by uuid references public.profiles(id),
 updated_at timestamptz not null default now()
);
create index if not exists harkat_geo_country_language_idx
 on public.harkat_communication_account_locales(locale,country_code);
alter table public.harkat_communication_account_locales enable row level security;
revoke all on public.harkat_communication_account_locales from public,anon,authenticated;
grant select,insert,update on public.harkat_communication_account_locales to service_role;

create table if not exists public.harkat_communication_geo_audit(
 id uuid primary key default gen_random_uuid(),
 account_id uuid not null references public.crm_accounts(id) on delete cascade,
 actor_id uuid not null references public.profiles(id),
 country_code text not null,
 locale text not null check(locale in ('es','en','pt','fr')),
 source text not null check(source in ('manual','apollo')),
 changed_at timestamptz not null default now()
);
alter table public.harkat_communication_geo_audit enable row level security;
revoke all on public.harkat_communication_geo_audit from public,anon,authenticated;
grant select,insert on public.harkat_communication_geo_audit to service_role;

create or replace function public.harkat_set_account_communication_geo(
 p_actor uuid,p_account uuid,p_country text,p_locale text,p_source text default 'manual'
) returns boolean language plpgsql security invoker set search_path=public,pg_temp as $$
declare changed uuid;
begin
 if not exists(select 1 from public.profiles where id=p_actor and role='owner' and status='active')
  then raise exception 'OWNER_REQUIRED'; end if;
 if not exists(select 1 from public.crm_accounts where id=p_account)
  then raise exception 'UNKNOWN_ACCOUNT'; end if;
 if p_country is null or p_country !~ '^[A-Z]{2}$' or p_locale not in ('es','en','pt','fr')
  or p_source not in ('manual','apollo') then raise exception 'INVALID_GEOGRAPHY';end if;
 -- Manual edits are authoritative; an Apollo sync cannot overwrite them.
 insert into public.harkat_communication_account_locales(account_id,country_code,locale,source,updated_by)
 values(p_account,p_country,p_locale,p_source,p_actor)
 on conflict(account_id) do update set
  country_code=excluded.country_code,locale=excluded.locale,source=excluded.source,
  updated_by=excluded.updated_by,updated_at=now()
 where excluded.source='manual' or public.harkat_communication_account_locales.source<>'manual'
 returning account_id into changed;
 if changed is null then return false; end if;
 insert into public.harkat_communication_geo_audit(account_id,actor_id,country_code,locale,source)
 values(p_account,p_actor,p_country,p_locale,p_source);
 return true;
end;$$;
revoke all on function public.harkat_set_account_communication_geo(uuid,uuid,text,text,text) from public,anon,authenticated;
grant execute on function public.harkat_set_account_communication_geo(uuid,uuid,text,text,text) to service_role;

alter table public.harkat_communication_campaigns
 add column if not exists target_locale text check(target_locale is null or target_locale in ('es','en','pt','fr')),
 add column if not exists target_country_code text check(target_country_code is null or target_country_code ~ '^[A-Z]{2}$');
alter table public.harkat_communication_recipients
 add column if not exists country_code text check(country_code is null or country_code ~ '^[A-Z]{2}$'),
 add column if not exists locale text check(locale is null or locale in ('es','en','pt','fr'));

create or replace function public.harkat_prepare_communication(
 p_campaign uuid,p_actor uuid,p_recipients jsonb
) returns integer
language plpgsql security invoker set search_path=public,pg_temp as $$
declare
 v_campaign public.harkat_communication_campaigns%rowtype;
 v_count integer;
 v_input_count integer;
begin
 select * into v_campaign from public.harkat_communication_campaigns
  where id=p_campaign for update;
 if not found or v_campaign.created_by<>p_actor or v_campaign.status<>'draft'
  or not exists(select 1 from public.profiles where id=p_actor and role='owner' and status='active') then
  raise exception 'INVALID_CAMPAIGN_OR_OWNER';
 end if;
 if v_campaign.target_locale is null then raise exception 'LANGUAGE_NOT_SELECTED'; end if;
 if jsonb_typeof(p_recipients)<>'array' then raise exception 'INVALID_RECIPIENT_SET'; end if;
 v_input_count:=jsonb_array_length(p_recipients);
 if v_input_count<1 or v_input_count>1000 then raise exception 'RECIPIENT_LIMIT'; end if;
 if (select count(distinct lower(btrim(x->>'email')))
   from jsonb_array_elements(p_recipients) as x)<>v_input_count
  then raise exception 'DUPLICATED_RECIPIENT'; end if;

 -- Re-check canonical contact, CRM stage, archive and permission during the
 -- same database transaction. Any changed eligibility aborts the whole set.
 with requested as (
  select x.account_id,lower(btrim(x.email)) as email,
   left(btrim(x.contact_name),120) as contact_name,
   x.country_code,x.locale
  from jsonb_to_recordset(p_recipients) as x(account_id uuid,email text,contact_name text,country_code text,locale text)
 ), eligible as (
  select r.*,a.id as canonical_account
  from requested r
  join public.crm_accounts a on a.id=r.account_id
  join public.harkat_communication_account_locales g on g.account_id=a.id
  left join public.organizations o on o.id=a.organization_id
  left join public.harkat_communication_preferences p on p.email=r.email
  where g.country_code=r.country_code and g.locale=r.locale
   and g.locale=v_campaign.target_locale
   and (v_campaign.target_country_code is null or g.country_code=v_campaign.target_country_code)
   and r.email ~* '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$'
   and length(r.email) between 5 and 254
   and exists(select 1 from public.crm_contacts c where c.account_id=a.id and lower(btrim(c.email))=r.email)
   and not exists(select 1 from public.crm_outbound_account_archives ar where ar.account_id=a.id)
   and p.blocked_at is null
   and (v_campaign.category in ('service_notice','critical_incident')
     or (p.marketing_opt_in_at is not null and p.marketing_consent_source is not null
      and p.marketing_opt_out_at is null))
   and (
    (v_campaign.audience='lost' and a.stage='lost')
    or (v_campaign.audience='prospects' and a.stage not in ('won','lost'))
    or (v_campaign.audience='churn' and a.stage='won' and o.active=false)
    or (v_campaign.audience='clients' and a.stage='won' and o.active=true and
      (exists(select 1 from public.organization_contracts cc where cc.organization_id=a.organization_id
         and cc.active and (cc.valid_until at time zone 'America/Mexico_City')::date
             >=(now() at time zone 'America/Mexico_City')::date)))
   )
 )
 insert into public.harkat_communication_recipients(campaign_id,account_id,email,contact_name,country_code,locale)
 select p_campaign,canonical_account,email,contact_name,country_code,locale from eligible;

 get diagnostics v_count = row_count;
 if v_count<>v_input_count then raise exception 'ELIGIBILITY_CHANGED'; end if;

 update public.harkat_communication_campaigns
  set status='prepared',recipient_count=v_count,prepared_at=now(),updated_at=now()
  where id=p_campaign;
 return v_count;
end;$$;

create or replace function public.harkat_delivery_eligible(p_job uuid)
 returns boolean language plpgsql stable security invoker set search_path=public,pg_temp as $$
declare v_valid boolean;
begin
 -- QA environments can lag canonical CRM archive migrations. A missing
 -- archive ledger MUST disable delivery rather than bypass exclusions.
 if to_regclass('public.crm_outbound_account_archives') is null then return false; end if;
 execute $eligibility$
select exists(
  select 1 from public.harkat_communication_delivery_jobs j
  join public.harkat_communication_recipients r on r.id=j.recipient_id
  join public.harkat_communication_campaigns c on c.id=j.campaign_id
  join public.crm_accounts a on a.id=r.account_id
  join public.harkat_communication_account_locales g on g.account_id=a.id
  left join public.organizations o on o.id=a.organization_id
  left join public.harkat_communication_preferences p on p.email=r.email
  where j.id=$1 and j.campaign_id=r.campaign_id
   and c.status='queued' and c.run_after<=now()
   and c.target_locale is not null and c.target_locale=g.locale
   and r.locale=g.locale and r.country_code=g.country_code
   and (c.target_country_code is null or g.country_code=c.target_country_code)
   and not exists(select 1 from public.crm_outbound_account_archives ar where ar.account_id=a.id)
   and exists(select 1 from public.crm_contacts ct
    where ct.account_id=a.id and lower(btrim(ct.email))=r.email)
   and p.blocked_at is null
   and (c.category in ('service_notice','critical_incident')
     or (p.marketing_opt_in_at is not null and p.marketing_consent_source is not null
      and p.marketing_opt_out_at is null))
   and (
    (c.audience='lost' and a.stage='lost')
    or (c.audience='prospects' and a.stage not in ('won','lost'))
    or (c.audience='churn' and a.stage='won' and o.active=false)
    or (c.audience='clients' and a.stage='won' and o.active=true and
     (exists(select 1 from public.organization_contracts cc where cc.organization_id=a.organization_id
       and cc.active and (cc.valid_until at time zone 'America/Mexico_City')::date
         >= (now() at time zone 'America/Mexico_City')::date)))
   )
 );
 $eligibility$ into v_valid using p_job;
 return coalesce(v_valid,false);
end;$$;

revoke all on function public.harkat_prepare_communication(uuid,uuid,jsonb) from public,anon,authenticated;
revoke all on function public.harkat_delivery_eligible(uuid) from public,anon,authenticated;
grant execute on function public.harkat_prepare_communication(uuid,uuid,jsonb) to service_role;
grant execute on function public.harkat_delivery_eligible(uuid) to service_role;

comment on table public.harkat_communication_account_locales is
 'Per-company, verified ISO country and language for segmented Harkat emails. Unknown countries have no row; never infer from email TLD.';
commit;
