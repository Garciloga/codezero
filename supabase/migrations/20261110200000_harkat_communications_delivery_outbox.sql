-- Harkat · deferred outbound delivery infrastructure.
-- Safe by default: no scheduler, no provider calls, no sending is enabled.
begin;

alter table public.harkat_communication_campaigns
 drop constraint if exists harkat_communication_campaigns_status_check;
alter table public.harkat_communication_campaigns
 add constraint harkat_communication_campaigns_status_check
 check(status in ('draft','prepared','queued','paused','completed'));
alter table public.harkat_communication_campaigns
 add column if not exists run_after timestamptz,
 add column if not exists queued_at timestamptz;

create table if not exists public.harkat_communication_delivery_jobs(
 id uuid primary key default gen_random_uuid(),
 campaign_id uuid not null references public.harkat_communication_campaigns(id) on delete cascade,
 recipient_id uuid not null unique references public.harkat_communication_recipients(id) on delete cascade,
 state text not null default 'queued' check(state in ('queued','claimed','accepted','retry','suppressed','uncertain')),
 attempts integer not null default 0 check(attempts between 0 and 3),
 next_attempt_at timestamptz not null default now(),
 claim_token uuid,
 claimed_at timestamptz,
 provider_message_id text,
 last_error_code text check(last_error_code is null or length(last_error_code)<=100),
 accepted_at timestamptz,
 updated_at timestamptz not null default now(),
 created_at timestamptz not null default now(),
 constraint harkat_delivery_claim_consistency check(
  (state='claimed' and claim_token is not null and claimed_at is not null)
  or (state<>'claimed' and claim_token is null)
 )
);
create index if not exists harkat_delivery_due_idx
 on public.harkat_communication_delivery_jobs(state,next_attempt_at,created_at);
create index if not exists harkat_delivery_campaign_idx
 on public.harkat_communication_delivery_jobs(campaign_id,state);
create unique index if not exists harkat_delivery_provider_unique
 on public.harkat_communication_delivery_jobs(provider_message_id) where provider_message_id is not null;

create table if not exists public.harkat_communication_dispatch_quotas(
 day_mx date primary key,
 reservations integer not null default 0 check(reservations between 0 and 100),
 updated_at timestamptz not null default now()
);

alter table public.harkat_communication_delivery_jobs enable row level security;
alter table public.harkat_communication_dispatch_quotas enable row level security;
revoke all on public.harkat_communication_delivery_jobs from public,anon,authenticated;
revoke all on public.harkat_communication_dispatch_quotas from public,anon,authenticated;
grant select,insert,update on public.harkat_communication_delivery_jobs to service_role;
grant select,insert,update on public.harkat_communication_dispatch_quotas to service_role;

-- The owner explicitly queues an already-prepared campaign, but that alone
-- never contacts a provider. Any approval to send is a separate server gate.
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
 if n<1 or n>1000 or n<>c.recipient_count then raise exception 'RECIPIENT_COUNT_CHANGED'; end if;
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
revoke all on function public.harkat_queue_communication(uuid,uuid,timestamptz)
 from public,anon,authenticated;
grant execute on function public.harkat_queue_communication(uuid,uuid,timestamptz) to service_role;

-- Revalidate every recipient at dispatch time, even if an earlier snapshot
-- was authorized. Preferences, archived accounts and subscription can change.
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
  left join public.organizations o on o.id=a.organization_id
  left join public.harkat_communication_preferences p on p.email=r.email
  where j.id=$1 and j.campaign_id=r.campaign_id
   and c.status='queued' and c.run_after<=now()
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
     (not exists(select 1 from public.organization_contracts cc where cc.organization_id=a.organization_id)
      or exists(select 1 from public.organization_contracts cc where cc.organization_id=a.organization_id
       and cc.active and (cc.valid_until at time zone 'America/Mexico_City')::date
         >= (now() at time zone 'America/Mexico_City')::date)))
   )
 );
 $eligibility$ into v_valid using p_job;
 return coalesce(v_valid,false);
end;$$;
revoke all on function public.harkat_delivery_eligible(uuid) from public,anon,authenticated;
grant execute on function public.harkat_delivery_eligible(uuid) to service_role;

-- Claim at most N jobs atomically under a single Mexico-day quota lock.
-- Claimed jobs are NEVER automatically recycled: after a timeout the
-- provider may have accepted the email, so manual reconciliation is safer.
create or replace function public.harkat_claim_communication_batch(
 p_limit integer default 1,p_daily_cap integer default 5
) returns table(job_id uuid,lease_token uuid,recipient_id uuid,campaign_id uuid)
language plpgsql security invoker set search_path=public,pg_temp as $$
declare day date; used integer; j record; token uuid; picked integer:=0;
begin
 if p_limit<1 or p_limit>5 or p_daily_cap<1 or p_daily_cap>100 then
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
revoke all on function public.harkat_claim_communication_batch(integer,integer)
 from public,anon,authenticated;
grant execute on function public.harkat_claim_communication_batch(integer,integer) to service_role;

-- Only the holder of a claimed lease can finalize, and the accepted provider
-- receipt is unique. Ambiguous outcomes stay uncertain, never auto-replayed.
create or replace function public.harkat_finish_communication_job(
 p_job uuid,p_lease uuid,p_state text,p_provider_message_id text default null,
 p_error_code text default null
) returns boolean language plpgsql security invoker set search_path=public,pg_temp as $$
declare n integer;
begin
 if p_state not in ('accepted','uncertain','suppressed','retry') or
  (p_state='accepted' and (p_provider_message_id is null or length(p_provider_message_id)<6))
 then raise exception 'INVALID_FINAL_STATE'; end if;
 update public.harkat_communication_delivery_jobs
 set state=p_state,claim_token=null,
  provider_message_id=case when p_state='accepted' then p_provider_message_id else null end,
  last_error_code=left(p_error_code,100),
  accepted_at=case when p_state='accepted' then now() else null end,
  next_attempt_at=case when p_state='retry' then now()+interval '60 minutes' else next_attempt_at end,
  updated_at=now()
 where id=p_job and claim_token=p_lease and state='claimed';
 get diagnostics n=row_count;
 return n=1;
end;$$;
revoke all on function public.harkat_finish_communication_job(uuid,uuid,text,text,text)
 from public,anon,authenticated;
grant execute on function public.harkat_finish_communication_job(uuid,uuid,text,text,text) to service_role;

comment on table public.harkat_communication_delivery_jobs is
 'Private outbox. No sends by SQL; provider delivery requires separate server gate and explicit owner-queued campaign.';
commit;
