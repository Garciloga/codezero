-- A one-time audited handover, not a per-post approval.
-- IMPORTANT: evidence is an operator attestation, NOT an API-backed proof
-- that an external ChatGPT automation was disabled. No writer or automatic
-- cutover endpoint is exposed. Fail closed until verified by a human operator.

create table if not exists nara.marketing_handover_evidence (
  id uuid primary key default gen_random_uuid(),
  workspace_id text not null default 'garciloga-marketing'
    check (workspace_id='garciloga-marketing'),
  owner_id uuid not null,
  automation_id text not null
    check (automation_id='6aebd8374f4c8191a1a8a5a1ec79bc7f'),
  automation_disabled_at timestamptz not null,
  buffer_verified_at timestamptz not null,
  metricool_verified_at timestamptz not null,
  buffer_organization_id text not null check (buffer_organization_id ~ '^[a-f0-9]{24}$'),
  buffer_channel_id text not null check (buffer_channel_id ~ '^[a-f0-9]{24}$'),
  metricool_brand_id text not null check (metricool_brand_id ~ '^[0-9]{1,20}$'),
  account_identity text not null check (account_identity ~ '^linkedin:[a-z0-9:_-]{1,110}$'),
  buffer_pages_complete boolean not null check (buffer_pages_complete is true),
  metricool_account_separation_checked boolean not null
    check (metricool_account_separation_checked is true),
  conflicting_posts integer not null default 0 check (conflicting_posts=0),
  scheduled_external_this_week integer not null
    check (scheduled_external_this_week between 0 and 100),
  week_start date not null,
  evidence_reference text not null
    check (length(trim(evidence_reference)) between 20 and 512),
  verified_at timestamptz not null default now(),
  valid_until timestamptz not null,
  created_at timestamptz not null default now()
);
alter table nara.marketing_handover_evidence enable row level security;
revoke all on nara.marketing_handover_evidence from public,anon,authenticated;
grant select,insert on nara.marketing_handover_evidence to service_role;
create index if not exists nara_handover_week_idx
  on nara.marketing_handover_evidence (workspace_id,week_start,verified_at desc);

create or replace function nara.validate_handover_attestation()
returns trigger language plpgsql security invoker set search_path='' as $$
begin
  if not exists(select 1 from public.profiles p
    where p.id=new.owner_id and p.role='owner' and p.status='active')
    or new.verified_at>now()+interval '1 minute'
    or new.verified_at<now()-interval '5 minutes'
    or new.automation_disabled_at>new.verified_at
    or new.automation_disabled_at<new.verified_at-interval '15 minutes'
    or new.buffer_verified_at>new.verified_at
    or new.buffer_verified_at<new.verified_at-interval '15 minutes'
    or new.metricool_verified_at>new.verified_at
    or new.metricool_verified_at<new.verified_at-interval '15 minutes'
    or new.valid_until<=new.verified_at
    or new.valid_until>new.verified_at+interval '15 minutes'
    or new.week_start<date_trunc('week',now() at time zone 'America/Mexico_City')::date
    or new.week_start>date_trunc('week',(now()+interval '7 days') at time zone 'America/Mexico_City')::date
  then raise exception 'handover_attestation_invalid'; end if;
  return new;
end $$;
drop trigger if exists nara_handover_validated on nara.marketing_handover_evidence;
create trigger nara_handover_validated before insert
  on nara.marketing_handover_evidence for each row
  execute function nara.validate_handover_attestation();
drop trigger if exists nara_handover_immutable on nara.marketing_handover_evidence;
create trigger nara_handover_immutable before update or delete
  on nara.marketing_handover_evidence for each row
  execute function nara.reject_record_mutation();

alter table nara.marketing_execution_authority
  add column if not exists handover_evidence_id uuid
    references nara.marketing_handover_evidence(id) on delete restrict;
alter table nara.marketing_execution_authority
  drop constraint if exists nara_backend_requires_handover;
alter table nara.marketing_execution_authority
  add constraint nara_backend_requires_handover check (
    active_executor<>'backend' or handover_evidence_id is not null
  );

-- Even a mistakenly enabled backend cannot reserve a mutation attempt
-- without a fresh, account-scoped, capacity-aware handover certificate.
create or replace function nara.require_handover_before_outbox()
returns trigger language plpgsql security invoker set search_path='' as $$
declare
  v_exec nara.marketing_execution_authority%rowtype;
  v_handover nara.marketing_handover_evidence%rowtype;
  v_job nara.publication_jobs%rowtype;
begin
  select * into v_exec from nara.marketing_execution_authority e
    where e.workspace_id='garciloga-marketing' for share;
  if not found or v_exec.active_executor<>'backend'
     or v_exec.backend_ready is not true
     or v_exec.cutover_verified_until is null
     or v_exec.cutover_verified_until<=now()
  then raise exception 'handover_not_verified'; end if;

  select * into v_handover from nara.marketing_handover_evidence h
    where h.id=v_exec.handover_evidence_id for share;
  if not found or v_handover.valid_until<=now()
    or v_handover.verified_at<now()-interval '15 minutes'
    or v_handover.conflicting_posts<>0
  then raise exception 'handover_not_verified'; end if;

  select * into v_job from nara.publication_jobs j
    where j.id=new.job_id for share;
  if not found or v_job.workspace_id<>'garciloga-marketing'
    or v_job.status<>'scheduled'
    or v_job.account_id is distinct from v_handover.buffer_channel_id
    or v_job.account_identity is distinct from v_handover.account_identity
    or v_job.approved_by is distinct from v_handover.owner_id
    or date_trunc('week',v_job.due_at at time zone 'America/Mexico_City')::date
        is distinct from v_handover.week_start
    or v_handover.scheduled_external_this_week +
      (select count(*) from nara.publication_jobs j
        where j.workspace_id='garciloga-marketing'
        and j.authorization_source='standing_policy'
        and j.status not in ('cancelled','failed')
        and date_trunc('week',j.due_at at time zone 'America/Mexico_City')::date
            = v_handover.week_start)>3
  then raise exception 'handover_weekly_quota_or_account_mismatch'; end if;
  return new;
end $$;
drop trigger if exists nara_require_handover_on_attempt
  on nara.buffer_outbound_attempts;
create trigger nara_require_handover_on_attempt before insert
  on nara.buffer_outbound_attempts for each row
  execute function nara.require_handover_before_outbox();

create or replace function public.nara_buffer_claim_next(p_now timestamptz default now())
returns table (
  job_id uuid, claim_token uuid, channel_id text, account_identity text,
  content_text text, due_at timestamptz
)
language plpgsql security invoker set search_path='' as $$
declare
  v_exec nara.marketing_execution_authority%rowtype;
  v_policy nara.marketing_autonomy_policy%rowtype;
  v_handover nara.marketing_handover_evidence%rowtype;
  v_job nara.publication_jobs%rowtype;
  v_token uuid;
  v_key text;
begin
  if p_now is null or abs(extract(epoch from now()-p_now)) > 60
  then raise exception 'clock_mismatch'; end if;

  -- Consistent lock order: executor, policy, job.
  select * into v_exec from nara.marketing_execution_authority e
    where e.workspace_id='garciloga-marketing' for share;
  if not found or v_exec.active_executor<>'backend'
    or v_exec.backend_ready is not true
    or v_exec.cutover_verified_until is null
    or v_exec.cutover_verified_until<=p_now then return; end if;

  select * into v_policy from nara.marketing_autonomy_policy p
    where p.workspace_id='garciloga-marketing' for share;
  if not found or v_policy.enabled is not true
    or v_policy.paid_spend_allowed is not false
    or not exists (
      select 1 from public.profiles p
      where p.id=v_policy.owner_id and p.role='owner' and p.status='active'
    ) then return; end if;

  -- An operator-attested, immutable provider/automation handover is required.
  select * into v_handover from nara.marketing_handover_evidence h
    where h.id=v_exec.handover_evidence_id
      and h.workspace_id='garciloga-marketing' for share;
  if not found or v_handover.valid_until<=p_now
    or v_handover.owner_id is distinct from v_policy.owner_id
    or v_handover.verified_at<p_now-interval '15 minutes'
    or v_handover.conflicting_posts<>0 then return; end if;

  select * into v_job from nara.publication_jobs j
  where j.workspace_id='garciloga-marketing'
    and j.provider='buffer' and j.channel='linkedin'
    and j.account_identity like 'linkedin:%'
    and j.status='scheduled'
    and j.authorization_source='standing_policy'
    and j.autonomy_policy_revision=v_policy.revision
    and j.approved_revision=j.revision
    and j.approved_by=v_policy.owner_id
    and j.channel=any(v_policy.allowed_channels)
    and j.due_at >= p_now+interval '15 minutes'
    and j.due_at <= p_now+interval '2 days'
    and j.attempts=0 and j.proof_id is null
    and j.claim_token is null and j.dispatch_key is null
    and not exists (select 1 from nara.buffer_outbound_attempts a
                    where a.job_id=j.id)
    and jsonb_typeof(j.payload->'text')='string'
    and length(trim(j.payload->>'text')) between 1 and 3000
    and j.payload->'media'='[]'::jsonb
  order by j.due_at,j.id for update skip locked limit 1;

  if not found then return; end if;

  -- The snapshot applies to exactly this account and the week of the job.
  if v_job.account_id is distinct from v_handover.buffer_channel_id
    or v_job.account_identity is distinct from v_handover.account_identity
    or date_trunc('week',v_job.due_at at time zone 'America/Mexico_City')::date
      is distinct from v_handover.week_start
    or v_handover.scheduled_external_this_week +
      (select count(*) from nara.publication_jobs j
        where j.workspace_id='garciloga-marketing'
          and j.authorization_source='standing_policy'
          and j.status not in ('cancelled','failed')
          and date_trunc('week',j.due_at at time zone 'America/Mexico_City')::date
            = v_handover.week_start) > 3
  then return; end if;

  v_token:=pg_catalog.gen_random_uuid();
  v_key:=v_job.id::text||':'||v_job.revision::text;

  -- Durable HTTP attempt reservation precedes the outbound call.
  insert into nara.buffer_outbound_attempts(job_id,claim_token,dispatch_key)
    values(v_job.id,v_token,v_key);
  update nara.publication_jobs j set
    status='dispatching', attempts=1, claim_token=v_token,
    dispatch_key=v_key, lease_until=p_now+interval '10 minutes',
    updated_at=p_now where j.id=v_job.id;

  insert into nara.publication_audit_events
    (job_id,actor_id,event_type,old_status,new_status,revision,metadata)
  values(v_job.id,null,'buffer_attempt_reserved','scheduled','dispatching',
    v_job.revision,pg_catalog.jsonb_build_object(
      'dispatch_key',v_key,'claim_token',v_token
    ));

  job_id:=v_job.id; claim_token:=v_token;
  channel_id:=v_job.account_id; account_identity:=v_job.account_identity;
  content_text:=v_job.payload->>'text'; due_at:=v_job.due_at;
  return next;
end $$;


revoke all on function public.nara_buffer_claim_next(timestamptz)
  from public,anon,authenticated;
grant execute on function public.nara_buffer_claim_next(timestamptz) to service_role;

create or replace function public.nara_buffer_verify_attempt(
  p_job uuid,p_token uuid
)
returns boolean
language plpgsql security invoker set search_path='' as $$
declare
  v_exec nara.marketing_execution_authority%rowtype;
  v_policy nara.marketing_autonomy_policy%rowtype;
  v_handover nara.marketing_handover_evidence%rowtype;
  v_job nara.publication_jobs%rowtype;
  v_attempt nara.buffer_outbound_attempts%rowtype;
begin
  select * into v_exec from nara.marketing_execution_authority e
    where e.workspace_id='garciloga-marketing' for share;
  if not found or v_exec.active_executor<>'backend'
    or v_exec.backend_ready is not true
    or v_exec.cutover_verified_until is null
    or v_exec.cutover_verified_until<=now() then return false; end if;

  -- The evidence is checked again just before the single HTTP attempt.
  select * into v_handover from nara.marketing_handover_evidence h
    where h.id=v_exec.handover_evidence_id
      and h.workspace_id='garciloga-marketing' for share;
  if not found or v_handover.valid_until<=now()
    or v_handover.verified_at<now()-interval '15 minutes'
    or v_handover.conflicting_posts<>0 then return false; end if;

  select * into v_policy from nara.marketing_autonomy_policy p
    where p.workspace_id='garciloga-marketing' for share;
  if not found or v_policy.enabled is not true
    or v_policy.paid_spend_allowed is not false then return false; end if;

  select * into v_job from nara.publication_jobs j
    where j.id=p_job and j.workspace_id='garciloga-marketing'
    for share;
  if not found or v_job.status<>'dispatching'
    or v_job.claim_token is distinct from p_token
    or v_job.provider<>'buffer' or v_job.channel<>'linkedin'
    or v_job.authorization_source<>'standing_policy'
    or v_job.autonomy_policy_revision is distinct from v_policy.revision
    or v_job.approved_revision is distinct from v_job.revision
    or v_job.approved_by is distinct from v_policy.owner_id
    or not (v_job.channel=any(v_policy.allowed_channels))
    or v_job.due_at < now()+interval '10 minutes'
  then return false; end if;

  if v_handover.owner_id is distinct from v_policy.owner_id
    or v_job.account_id is distinct from v_handover.buffer_channel_id
    or v_job.account_identity is distinct from v_handover.account_identity
    or date_trunc('week',v_job.due_at at time zone 'America/Mexico_City')::date
      is distinct from v_handover.week_start
    or v_handover.scheduled_external_this_week +
       (select count(*) from nara.publication_jobs j
        where j.workspace_id='garciloga-marketing'
          and j.authorization_source='standing_policy'
          and j.status not in ('cancelled','failed')
          and date_trunc('week',j.due_at at time zone 'America/Mexico_City')::date
            = v_handover.week_start) > 3
  then return false; end if;

  select * into v_attempt from nara.buffer_outbound_attempts a
    where a.job_id=p_job for share;
  return found and v_attempt.status='started'
    and v_attempt.claim_token=p_token;
end $$;


revoke all on function public.nara_buffer_verify_attempt(uuid,uuid)
  from public,anon,authenticated;
grant execute on function public.nara_buffer_verify_attempt(uuid,uuid) to service_role;

create or replace function public.nara_queue_owner_handover_status(p_actor uuid)
returns table(
  active_executor text,
  backend_ready boolean,
  handover_attested boolean,
  evidence_valid_until timestamptz,
  external_weekly_posts integer,
  evidence_week date
)
language plpgsql security invoker set search_path='' as $$
begin
  if p_actor is null or not exists(
    select 1 from public.profiles p where p.id=p_actor
    and p.role='owner' and p.status='active'
  ) then raise exception 'owner_required'; end if;
  return query select e.active_executor,e.backend_ready,
    (h.id is not null and h.valid_until>now()
      and h.verified_at>=now()-interval '15 minutes'
      and h.owner_id=p_actor and h.conflicting_posts=0),
    h.valid_until,h.scheduled_external_this_week,h.week_start
    from nara.marketing_execution_authority e
    left join nara.marketing_handover_evidence h
      on h.id=e.handover_evidence_id
    where e.workspace_id='garciloga-marketing';
end $$;
revoke all on function public.nara_queue_owner_handover_status(uuid)
  from public,anon,authenticated;
grant execute on function public.nara_queue_owner_handover_status(uuid)
  to service_role;
