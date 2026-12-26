-- Owner can cancel ONLY an internal, never-dispatched publication.
-- A cancellation has no effect on Buffer/Metricool posts scheduled outside Nara.
create or replace function public.nara_queue_owner_cancel_pending(
  p_actor uuid,
  p_job uuid,
  p_expected_revision integer,
  p_expected_status text,
  p_expected_content_hash text,
  p_expected_due_at timestamptz,
  p_expected_provider text,
  p_expected_channel text,
  p_expected_account_id text
)
returns text
language plpgsql security invoker set search_path = '' as $$
declare
  v_job nara.publication_jobs%rowtype;
begin
  if p_actor is null or not exists (
    select 1 from public.profiles p
    where p.id = p_actor and p.role = 'owner' and p.status = 'active'
  ) then raise exception 'owner_required'; end if;

  select * into v_job from nara.publication_jobs j
  where j.id = p_job and j.workspace_id = 'garciloga-marketing'
  for update;
  if not found then raise exception 'not_found'; end if;

  if v_job.revision is distinct from p_expected_revision
    or v_job.status is distinct from p_expected_status
    or v_job.content_hash is distinct from p_expected_content_hash
    or v_job.due_at is distinct from p_expected_due_at
    or v_job.provider is distinct from p_expected_provider
    or v_job.channel is distinct from p_expected_channel
    or v_job.account_id is distinct from p_expected_account_id
  then raise exception 'write_conflict'; end if;

  -- Fail closed once there is any evidence a dispatcher may have seen the job.
  -- In particular, `reconcile` or `retry_wait` must not be silently cancelled:
  -- a provider could already have accepted the post.
  if v_job.status not in ('draft','pending_approval','approved','scheduled')
    or v_job.attempts <> 0
    or v_job.proof_id is not null
    or v_job.claim_token is not null
    or v_job.dispatch_key is not null
    or v_job.lease_until is not null
    or v_job.next_attempt_at is not null
  then raise exception 'dispatch_or_publication_may_exist'; end if;

  update nara.publication_jobs j
  set status = 'cancelled', approved_revision = null,
    approved_by = null, approved_at = null, updated_at = now()
  where j.id = p_job;

  insert into nara.publication_audit_events(
    job_id,actor_id,event_type,old_status,new_status,revision,metadata
  ) values (
    p_job,p_actor,'owner_cancelled_before_dispatch',
    v_job.status,'cancelled',v_job.revision,
    pg_catalog.jsonb_build_object(
      'scope','internal_queue_only','content_hash',v_job.content_hash,
      'provider',v_job.provider,'channel',v_job.channel,
      'account_identity',v_job.account_identity,'account_id',v_job.account_id,
      'scheduled_at',v_job.due_at
    )
  );

  return 'cancelled';
end $$;

revoke all on function public.nara_queue_owner_cancel_pending(
  uuid,uuid,integer,text,text,timestamptz,text,text,text
) from public, anon, authenticated;
grant execute on function public.nara_queue_owner_cancel_pending(
  uuid,uuid,integer,text,text,timestamptz,text,text,text
) to service_role;
