-- Claim only already-approved, due publications. No external provider calls here.
-- This schema is not exposed through the client Supabase API.
create or replace function nara.claim_approved_publication(p_now timestamptz, p_lease_seconds integer default 300)
returns table (job_id uuid, dispatch_token text, provider text, channel text, account_id text)
language plpgsql security invoker set search_path = '' as $$
declare
  v_job nara.publication_jobs%rowtype;
  v_token uuid;
begin
  if p_lease_seconds < 30 or p_lease_seconds > 900 or p_now is null then
    raise exception 'invalid_lease';
  end if;

  select * into v_job
  from nara.publication_jobs j
  where j.status = 'scheduled'
    and j.due_at <= p_now
    and j.approved_by is not null
    and j.approved_revision = j.revision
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
