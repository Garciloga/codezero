-- Recheck delegation immediately before the HTTP mutation.
-- This narrows the pause/cutover race after the durable outbox reservation.
-- It is deliberately read-only: it never schedules, retries or creates posts.
create or replace function public.nara_buffer_verify_attempt(
  p_job uuid,p_token uuid
)
returns boolean
language plpgsql security invoker set search_path='' as $$
declare
  v_exec nara.marketing_execution_authority%rowtype;
  v_policy nara.marketing_autonomy_policy%rowtype;
  v_job nara.publication_jobs%rowtype;
  v_attempt nara.buffer_outbound_attempts%rowtype;
begin
  select * into v_exec from nara.marketing_execution_authority e
    where e.workspace_id='garciloga-marketing' for share;
  if not found or v_exec.active_executor<>'backend'
    or v_exec.backend_ready is not true
    or v_exec.cutover_verified_until is null
    or v_exec.cutover_verified_until<=now() then return false; end if;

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

  select * into v_attempt from nara.buffer_outbound_attempts a
    where a.job_id=p_job for share;
  return found and v_attempt.status='started'
    and v_attempt.claim_token=p_token;
end $$;

revoke all on function public.nara_buffer_verify_attempt(uuid,uuid)
  from public,anon,authenticated;
grant execute on function public.nara_buffer_verify_attempt(uuid,uuid)
  to service_role;
