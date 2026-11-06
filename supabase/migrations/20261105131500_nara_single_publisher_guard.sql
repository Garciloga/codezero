-- One active writer for organic marketing. The existing ChatGPT autopilot
-- remains the owner. No second backend publisher may claim jobs by default.
create table if not exists nara.marketing_execution_authority (
  workspace_id text primary key check (workspace_id='garciloga-marketing'),
  active_executor text not null default 'chatgpt'
    check (active_executor in ('chatgpt','backend')),
  backend_ready boolean not null default false,
  updated_at timestamptz not null default now(),
  check (active_executor='chatgpt' or backend_ready=true)
);
alter table nara.marketing_execution_authority enable row level security;
revoke all on nara.marketing_execution_authority from public,anon,authenticated;
grant select,insert,update on nara.marketing_execution_authority to service_role;
insert into nara.marketing_execution_authority
  (workspace_id,active_executor,backend_ready)
values ('garciloga-marketing','chatgpt',false)
on conflict (workspace_id) do nothing;

-- Published status of the execution plan, not a provider publication receipt.
create or replace function public.nara_queue_owner_execution_state(p_actor uuid)
returns table(active_executor text, backend_ready boolean, updated_at timestamptz)
language plpgsql security invoker set search_path='' as $$
begin
  if p_actor is null or not exists (
    select 1 from public.profiles p
    where p.id=p_actor and p.role='owner' and p.status='active'
  ) then raise exception 'owner_required'; end if;
  return query select e.active_executor,e.backend_ready,e.updated_at
    from nara.marketing_execution_authority e
    where e.workspace_id='garciloga-marketing';
end $$;
revoke all on function public.nara_queue_owner_execution_state(uuid)
  from public,anon,authenticated;
grant execute on function public.nara_queue_owner_execution_state(uuid) to service_role;

-- Reconcile and authorize a one-time cutover separately before changing
-- active_executor to backend. This migration deliberately grants NO writer
-- that can switch the active executor.

-- Owner pause/changes fence autonomous dispatches.
-- Claim only already-approved, due publications. No external provider calls here.
-- This schema is not exposed through the client Supabase API.
create or replace function nara.claim_approved_publication(p_now timestamptz, p_lease_seconds integer default 300)
returns table (job_id uuid, dispatch_token text, provider text, channel text, account_id text)
language plpgsql security invoker set search_path = '' as $$
declare
  v_job nara.publication_jobs%rowtype;
  v_token uuid;
  v_policy nara.marketing_autonomy_policy%rowtype;
  v_executor nara.marketing_execution_authority%rowtype;
begin
  if p_lease_seconds < 30 or p_lease_seconds > 900 or p_now is null then
    raise exception 'invalid_lease';
  end if;

  -- A single executor can own social publishing. The ChatGPT autopilot
  -- remains the only active executor until a separately audited handover.
  select * into v_executor from nara.marketing_execution_authority e
    where e.workspace_id='garciloga-marketing' for share;
  if not found or v_executor.active_executor <> 'backend'
    or v_executor.backend_ready is not true then
    return;
  end if;

  -- Lock standing policy before a job to prevent race with owner pause.
  select * into v_policy from nara.marketing_autonomy_policy p
  where p.workspace_id='garciloga-marketing' for share;

  select * into v_job
  from nara.publication_jobs j
  where j.status = 'scheduled'
    and j.due_at <= p_now
    and j.approved_by is not null
    and j.approved_revision = j.revision
    and (
      j.authorization_source = 'per_post'
      or (
        j.authorization_source = 'standing_policy'
        and v_policy.enabled is true and v_policy.paid_spend_allowed is false
        and j.autonomy_policy_revision = v_policy.revision
        and j.approved_by = v_policy.owner_id
        and j.channel = any(v_policy.allowed_channels)
      )
    )
    and j.proof_id is null
    and j.attempts < 3
  order by j.due_at, j.id
  for update skip locked limit 1;

  if not found then return; end if;
  v_token := pg_catalog.gen_random_uuid();

  update nara.publication_jobs j
  set status = 'dispatching',
      attempts = j.attempts + 1,
      dispatch_key = coalesce(j.dispatch_key, j.id::text || ':' || j.revision::text),
      claim_token = v_token,
      lease_until = p_now + make_interval(secs => p_lease_seconds),
      updated_at = p_now
  where j.id = v_job.id;

  insert into nara.publication_audit_events
    (job_id, actor_id, event_type, old_status, new_status, revision, metadata)
  values (v_job.id, null, 'dispatch_claimed', 'scheduled', 'dispatching',
    v_job.revision, pg_catalog.jsonb_build_object('claim_token', v_token));

  job_id := v_job.id;
  dispatch_token := v_token::text;
  provider := v_job.provider;
  channel := v_job.channel;
  account_id := v_job.account_id;
  return next;
end $$;

revoke all on function nara.claim_approved_publication(timestamptz, integer)
  from public, anon, authenticated;
grant execute on function nara.claim_approved_publication(timestamptz, integer)
  to service_role;

-- A dispatching job with an expired lease MUST be reconciled remotely, never
-- claimed again automatically. Only scheduled jobs are eligible.
