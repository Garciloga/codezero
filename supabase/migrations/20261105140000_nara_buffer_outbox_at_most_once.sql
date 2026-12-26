-- Buffer scheduling outbox with at-most-one request per internal job.
--
-- Buffer does not document a createPost idempotency token. We therefore
-- reserve the single HTTP attempt BEFORE making a network request; ambiguous
-- results are frozen for reconciliation, never automatically retried.
-- Defaults prevent any backend dispatch while ChatGPT remains the executor.

alter table nara.marketing_execution_authority
  add column if not exists cutover_verified_until timestamptz;

alter table nara.publication_jobs
  drop constraint if exists publication_jobs_status_check;
alter table nara.publication_jobs
  add constraint publication_jobs_status_check check (status in (
    'draft','pending_approval','approved','scheduled','dispatching',
    'external_scheduled','reconcile','published','retry_wait','failed','cancelled'
  ));
alter table nara.publication_jobs
  drop constraint if exists approved_states_require_approval;
alter table nara.publication_jobs
  add constraint approved_states_require_approval check (
    status not in ('approved','scheduled','dispatching','external_scheduled',
                   'reconcile','retry_wait','published')
    or approved_revision = revision
  );

create table if not exists nara.buffer_outbound_attempts (
  job_id uuid primary key references nara.publication_jobs(id) on delete restrict,
  claim_token uuid not null unique,
  dispatch_key text not null unique,
  status text not null default 'started'
    check (status in ('started','accepted_scheduled','reconcile','sent','error')),
  remote_post_id text unique,
  remote_status text,
  requested_at timestamptz not null default now(),
  responded_at timestamptz,
  checked_at timestamptz,
  constraint remote_id_if_confirmed check (
    status not in ('accepted_scheduled','sent')
    or (remote_post_id is not null and length(trim(remote_post_id))>0)
  )
);
alter table nara.buffer_outbound_attempts enable row level security;
revoke all on nara.buffer_outbound_attempts from public, anon, authenticated;
grant select,insert,update on nara.buffer_outbound_attempts to service_role;

create or replace function public.nara_buffer_claim_next(p_now timestamptz default now())
returns table (
  job_id uuid, claim_token uuid, channel_id text, account_identity text,
  content_text text, due_at timestamptz
)
language plpgsql security invoker set search_path='' as $$
declare
  v_exec nara.marketing_execution_authority%rowtype;
  v_policy nara.marketing_autonomy_policy%rowtype;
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
grant execute on function public.nara_buffer_claim_next(timestamptz)
  to service_role;

-- Retire the old private claim entrypoint from service_role so a later
-- worker cannot accidentally bypass our durable one-shot outbox.
revoke execute on function nara.claim_approved_publication(timestamptz,integer)
  from service_role;

create or replace function public.nara_buffer_record_scheduling(
  p_job uuid, p_token uuid, p_outcome text,
  p_remote_post_id text default null,
  p_at timestamptz default now()
)
returns text
language plpgsql security invoker set search_path='' as $$
declare
  v_job nara.publication_jobs%rowtype;
  v_attempt nara.buffer_outbound_attempts%rowtype;
  v_status text;
begin
  if p_outcome not in ('accepted_scheduled','uncertain')
    or p_at is null then raise exception 'invalid_outcome'; end if;
  select * into v_job from nara.publication_jobs j
    where j.id=p_job and j.workspace_id='garciloga-marketing'
    for update;
  select * into v_attempt from nara.buffer_outbound_attempts a
    where a.job_id=p_job for update;
  if not found or v_job.status<>'dispatching'
    or v_job.claim_token is distinct from p_token
    or v_attempt.claim_token is distinct from p_token
    or v_attempt.status<>'started'
  then raise exception 'invalid_dispatch_fence'; end if;

  if p_outcome='accepted_scheduled'
    and (p_remote_post_id is null or
      p_remote_post_id !~ '^[a-zA-Z0-9:_-]{1,200}$')
  then raise exception 'invalid_provider_post_id'; end if;

  v_status:=case when p_outcome='accepted_scheduled'
    then 'external_scheduled' else 'reconcile' end;

  update nara.buffer_outbound_attempts a set
    status=case when p_outcome='accepted_scheduled'
      then 'accepted_scheduled' else 'reconcile' end,
    remote_post_id=case when p_outcome='accepted_scheduled'
      then p_remote_post_id else null end,
    remote_status=case when p_outcome='accepted_scheduled'
      then 'scheduled' else null end,
    responded_at=p_at
  where a.job_id=p_job;
  update nara.publication_jobs j set
    status=v_status,lease_until=null,updated_at=p_at
  where j.id=p_job;

  insert into nara.publication_audit_events
    (job_id,actor_id,event_type,old_status,new_status,revision,metadata)
  values(p_job,null,'buffer_schedule_result','dispatching',v_status,
    v_job.revision,pg_catalog.jsonb_build_object(
      'provider_post_id',p_remote_post_id,'outcome',p_outcome
    ));
  return v_status;
end $$;
revoke all on function public.nara_buffer_record_scheduling(
  uuid,uuid,text,text,timestamptz) from public,anon,authenticated;
grant execute on function public.nara_buffer_record_scheduling(
  uuid,uuid,text,text,timestamptz) to service_role;

-- Confirmation is a separate, read-only-provider observation.
-- A scheduled Buffer ID is NOT a publication receipt.
create or replace function public.nara_buffer_confirm_delivery(
  p_job uuid, p_post_id text, p_status text,
  p_sent_at timestamptz default null,
  p_external_link text default null, p_checked_at timestamptz default now()
)
returns text
language plpgsql security invoker set search_path='' as $$
declare
  v_job nara.publication_jobs%rowtype;
  v_attempt nara.buffer_outbound_attempts%rowtype;
  v_receipt uuid;
begin
  if p_checked_at is null or p_status not in ('scheduled','sending','sent','error')
    or p_post_id is null or p_post_id !~ '^[A-Za-z0-9:_-]{1,200}$'
    or p_sent_at>p_checked_at+interval '5 minutes'
    or (p_external_link is not null and
      p_external_link !~ '^https://([a-z0-9-]+\.)?linkedin\.com/')
  then raise exception 'invalid_delivery_evidence'; end if;

  select * into v_job from nara.publication_jobs j
    where j.id=p_job and j.workspace_id='garciloga-marketing' for update;
  if not found or v_job.status not in ('external_scheduled','reconcile')
    then raise exception 'invalid_delivery_state'; end if;

  select * into v_attempt from nara.buffer_outbound_attempts a
    where a.job_id=p_job for update;
  if not found or v_attempt.remote_post_id is distinct from p_post_id
    or v_attempt.status not in ('accepted_scheduled','reconcile')
    then raise exception 'missing_provider_identity'; end if;

  if p_status='sent' then
    if p_sent_at is null or p_sent_at>p_checked_at+interval '5 minutes'
      then raise exception 'unverified_sent_at'; end if;
    insert into nara.publication_receipts(
      job_id,provider,provider_post_id,network_url,provider_confirmed_at,retrieved_at
    ) values (
      p_job,'buffer',p_post_id,p_external_link,p_sent_at,p_checked_at
    ) returning id into v_receipt;
    update nara.publication_jobs j set
      status='published',proof_id=v_receipt,lease_until=null,
      updated_at=p_checked_at where j.id=p_job;
    update nara.buffer_outbound_attempts a set
      status='sent',remote_status='sent',checked_at=p_checked_at
      where a.job_id=p_job;
    insert into nara.publication_audit_events
      (job_id,actor_id,event_type,old_status,new_status,revision,metadata)
    values (p_job,null,'buffer_confirmed_sent',v_job.status,'published',
      v_job.revision,pg_catalog.jsonb_build_object('provider_post_id',p_post_id));
    return 'published';
  end if;

  if p_status='error' then
    update nara.publication_jobs j set
      status='reconcile',updated_at=p_checked_at where j.id=p_job;
    update nara.buffer_outbound_attempts a set
      status='error',remote_status='error',checked_at=p_checked_at
      where a.job_id=p_job;
    insert into nara.publication_audit_events
      (job_id,actor_id,event_type,old_status,new_status,revision,metadata)
    values(p_job,null,'buffer_delivery_error',v_job.status,'reconcile',
      v_job.revision,pg_catalog.jsonb_build_object('provider_post_id',p_post_id));
    return 'reconcile';
  end if;

  update nara.buffer_outbound_attempts a set
    remote_status=p_status,checked_at=p_checked_at where a.job_id=p_job;
  return v_job.status;
end $$;

revoke all on function public.nara_buffer_confirm_delivery(
  uuid,text,text,timestamptz,text,timestamptz) from public,anon,authenticated;
grant execute on function public.nara_buffer_confirm_delivery(
  uuid,text,text,timestamptz,text,timestamptz) to service_role;

create or replace function public.nara_buffer_list_delivery_checks(
  p_limit integer default 10
)
returns table(
  job_id uuid, remote_post_id text, content_text text, channel_id text,
  due_at timestamptz
)
language plpgsql security invoker set search_path='' as $$
begin
  if p_limit is null or p_limit not between 1 and 30
    then raise exception 'invalid_limit'; end if;
  return query
    select j.id,a.remote_post_id,j.payload->>'text',
      j.account_id,j.due_at
    from nara.publication_jobs j
    join nara.buffer_outbound_attempts a on a.job_id=j.id
    where j.workspace_id='garciloga-marketing'
      and j.provider='buffer' and j.channel='linkedin'
      and j.status='external_scheduled'
      and a.status='accepted_scheduled'
      and a.remote_post_id is not null
    order by j.due_at,j.id limit p_limit;
end $$;
revoke all on function public.nara_buffer_list_delivery_checks(integer)
  from public,anon,authenticated;
grant execute on function public.nara_buffer_list_delivery_checks(integer)
  to service_role;

-- No public handover writer. A separately reviewed operator cutover must:
-- (1) stop the ChatGPT autopilot; (2) reconcile Buffer AND Metricool;
-- (3) set backend_ready, active_executor, cutover_verified_until via secured
-- SQL with explicit review. Without a future cutover, this code cannot send.
