-- Harkat Communications · atomically prepare bounded, consent-checked recipient snapshots.
-- Drafts are not sent. No scheduler, email provider or CRON is enabled by this SQL.
begin;

alter table public.harkat_communication_campaigns
  drop constraint if exists harkat_communication_campaigns_status_check;
alter table public.harkat_communication_campaigns
  add constraint harkat_communication_campaigns_status_check
  check (status in ('draft','prepared'));
alter table public.harkat_communication_campaigns
  add column if not exists prepared_at timestamptz,
  add column if not exists recipient_count integer not null default 0
    check(recipient_count between 0 and 1000);

create table if not exists public.harkat_communication_recipients (
 id uuid primary key default gen_random_uuid(),
 campaign_id uuid not null references public.harkat_communication_campaigns(id) on delete cascade,
 account_id uuid references public.crm_accounts(id) on delete set null,
 email text not null check (email=lower(btrim(email)) and length(email) between 5 and 254),
 contact_name text check (contact_name is null or length(contact_name)<=120),
 state text not null default 'prepared' check (state='prepared'),
 created_at timestamptz not null default now(),
 unique(campaign_id,email)
);
create index if not exists harkat_communication_recipients_email_idx
 on public.harkat_communication_recipients(email);

alter table public.harkat_communication_recipients enable row level security;
revoke all on public.harkat_communication_recipients from public,anon,authenticated;
grant select,insert,delete on public.harkat_communication_recipients to service_role;

-- Data API callers cannot invoke either routine. The authenticated server
-- passes its validated owner ID and operates under service_role.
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
   left(btrim(x.contact_name),120) as contact_name
  from jsonb_to_recordset(p_recipients) as x(account_id uuid,email text,contact_name text)
 ), eligible as (
  select r.*,a.id as canonical_account
  from requested r
  join public.crm_accounts a on a.id=r.account_id
  left join public.organizations o on o.id=a.organization_id
  left join public.harkat_communication_preferences p on p.email=r.email
  where r.email ~* '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$'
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
      (not exists(select 1 from public.organization_contracts cc where cc.organization_id=a.organization_id)
       or exists(select 1 from public.organization_contracts cc where cc.organization_id=a.organization_id
         and cc.active and (cc.valid_until at time zone 'America/Mexico_City')::date
             >=(now() at time zone 'America/Mexico_City')::date)))
   )
 )
 insert into public.harkat_communication_recipients(campaign_id,account_id,email,contact_name)
 select p_campaign,canonical_account,email,contact_name from eligible;

 get diagnostics v_count = row_count;
 if v_count<>v_input_count then raise exception 'ELIGIBILITY_CHANGED'; end if;

 update public.harkat_communication_campaigns
  set status='prepared',recipient_count=v_count,prepared_at=now(),updated_at=now()
  where id=p_campaign;
 return v_count;
end;$$;
revoke all on function public.harkat_prepare_communication(uuid,uuid,jsonb)
 from public,anon,authenticated;
grant execute on function public.harkat_prepare_communication(uuid,uuid,jsonb) to service_role;

create or replace function public.harkat_reset_communication(
 p_campaign uuid,p_actor uuid
) returns boolean
language plpgsql security invoker set search_path=public,pg_temp as $$
declare v_status text;
begin
 select status into v_status from public.harkat_communication_campaigns
  where id=p_campaign and created_by=p_actor for update;
 if v_status is distinct from 'prepared'
  or not exists(select 1 from public.profiles where id=p_actor and role='owner' and status='active')
  then raise exception 'CAMPAIGN_NOT_PREPARED'; end if;
 delete from public.harkat_communication_recipients where campaign_id=p_campaign;
 update public.harkat_communication_campaigns
 set status='draft',recipient_count=0,prepared_at=null,updated_at=now()
 where id=p_campaign;
 return true;
end;$$;
revoke all on function public.harkat_reset_communication(uuid,uuid)
 from public,anon,authenticated;
grant execute on function public.harkat_reset_communication(uuid,uuid) to service_role;

comment on table public.harkat_communication_recipients is
 'Private snapshot only; no dispatch worker exists. State prepared is non-sending.';
commit;
