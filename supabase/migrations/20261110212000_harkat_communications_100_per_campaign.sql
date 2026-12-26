-- Harkat: a single owner-confirmed campaign may contain up to 100 distinct
-- consent-checked recipients. Preserve safe per-message outbox receipts.
-- The worker dispatches at most ten messages per minute; the cap stays 100/day.
begin;

alter table public.harkat_communication_campaigns
 drop constraint if exists harkat_communication_campaigns_recipient_count_check;
alter table public.harkat_communication_campaigns
 add constraint harkat_communication_campaigns_recipient_count_check
 check (recipient_count between 0 and 100);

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
 if v_input_count<1 or v_input_count>100 then raise exception 'RECIPIENT_LIMIT'; end if;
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
      (exists(select 1 from public.organization_contracts cc where cc.organization_id=a.organization_id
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

create or replace function public.harkat_queue_communication(
 p_campaign uuid,p_actor uuid,p_run_after timestamptz
) returns integer language plpgsql security invoker set search_path=public,pg_temp as $$
declare c public.harkat_communication_campaigns%rowtype; n integer; inserted integer;
begin
 select * into c from public.harkat_communication_campaigns
  where id=p_campaign for update;
 if not found or c.created_by<>p_actor or c.status<>'prepared'
  or not exists(select 1 from public.profiles where id=p_actor and role='owner' and status='active')
 then raise exception 'NOT_AUTHORIZED_OR_NOT_PREPARED'; end if;
 if p_run_after is null or p_run_after<now()-interval '1 minute'
  or p_run_after>now()+interval '90 days'
 then raise exception 'INVALID_SCHEDULE'; end if;
 select count(*) into n from public.harkat_communication_recipients
  where campaign_id=p_campaign;
 if n<1 or n>100 or n<>c.recipient_count then raise exception 'RECIPIENT_COUNT_CHANGED'; end if;
 insert into public.harkat_communication_delivery_jobs(campaign_id,recipient_id,next_attempt_at)
  select p_campaign,r.id,p_run_after from public.harkat_communication_recipients r
  where r.campaign_id=p_campaign;
 get diagnostics inserted=row_count;
 if inserted<>n then raise exception 'OUTBOX_INSERT_INCOMPLETE'; end if;
 update public.harkat_communication_campaigns
  set status='queued',run_after=p_run_after,queued_at=now(),updated_at=now()
  where id=p_campaign;
 return inserted;
end;$$;

create or replace function public.harkat_claim_communication_batch(
 p_limit integer default 1,p_daily_cap integer default 100
) returns table(job_id uuid,lease_token uuid,recipient_id uuid,campaign_id uuid)
language plpgsql security invoker set search_path=public,pg_temp as $$
declare day date; used integer; j record; token uuid; picked integer:=0;
begin
 if p_limit<1 or p_limit>10 or p_daily_cap<1 or p_daily_cap>100 then
  raise exception 'INVALID_DISPATCH_LIMIT'; end if;
 day:=(now() at time zone 'America/Mexico_City')::date;
 insert into public.harkat_communication_dispatch_quotas(day_mx,reservations)
 values(day,0) on conflict(day_mx) do nothing;
 select reservations into used from public.harkat_communication_dispatch_quotas
  where day_mx=day for update;
 if used>=p_daily_cap then return; end if;
 for j in
  select d.id,d.recipient_id,d.campaign_id from public.harkat_communication_delivery_jobs d
  join public.harkat_communication_campaigns c on c.id=d.campaign_id
  where d.state in ('queued','retry') and d.attempts<3
   and d.next_attempt_at<=now() and c.status='queued'
   and c.run_after<=now()
  order by d.created_at,d.id
  limit least(p_limit,p_daily_cap-used)
  for update of d skip locked
 loop
  if not public.harkat_delivery_eligible(j.id) then
   update public.harkat_communication_delivery_jobs
   set state='suppressed',last_error_code='NO_LONGER_ELIGIBLE',updated_at=now()
   where id=j.id;
   continue;
  end if;
  token:=gen_random_uuid();
  update public.harkat_communication_delivery_jobs
   set state='claimed',claim_token=token,claimed_at=now(),
    attempts=attempts+1,updated_at=now() where id=j.id;
  used:=used+1;picked:=picked+1;
  update public.harkat_communication_dispatch_quotas
   set reservations=used,updated_at=now() where day_mx=day;
  job_id:=j.id;lease_token:=token;recipient_id:=j.recipient_id;campaign_id:=j.campaign_id;
  return next;
 end loop;
end;$$;

revoke all on function public.harkat_prepare_communication(uuid,uuid,jsonb) from public,anon,authenticated;
revoke all on function public.harkat_queue_communication(uuid,uuid,timestamptz) from public,anon,authenticated;
revoke all on function public.harkat_claim_communication_batch(integer,integer) from public,anon,authenticated;
grant execute on function public.harkat_prepare_communication(uuid,uuid,jsonb) to service_role;
grant execute on function public.harkat_queue_communication(uuid,uuid,timestamptz) to service_role;
grant execute on function public.harkat_claim_communication_batch(integer,integer) to service_role;
comment on function public.harkat_claim_communication_batch(integer,integer) is
 'Dispatch up to 10 individual jobs per tick, with 100 daily quota reservations per Mexico City day; never automatically replay uncertain sends.';
commit;
