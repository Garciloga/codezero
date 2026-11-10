-- Harkat: explicit outreach series, bounded 100-contact batches and durable cross-batch deduplication.
-- Sending remains subject to separate owner authorization and existing delivery flags.
begin;

alter table public.harkat_communication_campaigns
 add column if not exists batch_series_id uuid not null default gen_random_uuid(),
 add column if not exists batch_number integer not null default 1 check (batch_number between 1 and 100000);
create unique index if not exists harkat_campaign_series_batch_unique
 on public.harkat_communication_campaigns(batch_series_id,batch_number);
create index if not exists harkat_campaign_series_status_idx
 on public.harkat_communication_campaigns(batch_series_id,status);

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
 -- Serialize preparations from the same outreach series; the DB is the final dedupe guard.
 perform pg_advisory_xact_lock(hashtextextended(v_campaign.batch_series_id::text,0));
 if v_campaign.target_locale is null then raise exception 'LANGUAGE_NOT_SELECTED'; end if;
 if jsonb_typeof(p_recipients)<>'array' then raise exception 'INVALID_RECIPIENT_SET'; end if;
 v_input_count:=jsonb_array_length(p_recipients);
 if v_input_count<1 or v_input_count>100 then raise exception 'RECIPIENT_LIMIT'; end if;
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
  where not exists (
    select 1 from public.harkat_communication_recipients earlier
    join public.harkat_communication_campaigns prior on prior.id=earlier.campaign_id
    where prior.batch_series_id=v_campaign.batch_series_id
      and prior.id<>p_campaign and prior.created_by=p_actor
      and prior.status in ('prepared','queued','paused','completed')
      and lower(btrim(earlier.email))=r.email
   )
   and g.country_code=r.country_code and g.locale=r.locale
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



revoke all on function public.harkat_prepare_communication(uuid,uuid,jsonb) from public,anon,authenticated;
grant execute on function public.harkat_prepare_communication(uuid,uuid,jsonb) to service_role;
commit;
