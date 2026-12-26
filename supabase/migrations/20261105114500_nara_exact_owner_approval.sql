-- Require exact reviewed destination, text hash and planned time, not merely a revision.
-- Revoke the original owner RPC from service_role so it cannot bypass these checks.
create or replace function public.nara_queue_owner_transition_guarded(
  p_actor uuid,
  p_job uuid,
  p_action text,
  p_expected_revision integer,
  p_expected_status text,
  p_expected_content_hash text,
  p_expected_due_at timestamptz,
  p_expected_provider text,
  p_expected_channel text,
  p_expected_account_id text,
  p_at timestamptz default now()
)
returns text
language plpgsql security invoker set search_path = '' as $$
declare
  v_job nara.publication_jobs%rowtype;
  v_status text;
begin
  if p_actor is null or not exists (
    select 1 from public.profiles p
    where p.id = p_actor and p.role = 'owner' and p.status = 'active'
  ) then raise exception 'owner_required'; end if;

  if p_action is null or p_action not in ('submit','approve','reject','schedule')
    or p_at is null then raise exception 'invalid_action'; end if;

  select * into v_job from nara.publication_jobs j
  where j.id = p_job and j.workspace_id = 'garciloga-marketing'
  for update;
  if not found then raise exception 'not_found'; end if;

  -- Null-safe comparisons: changing any reviewed field invalidates the action.
  if v_job.revision is distinct from p_expected_revision
    or v_job.status is distinct from p_expected_status
    or v_job.content_hash is distinct from p_expected_content_hash
    or v_job.due_at is distinct from p_expected_due_at
    or v_job.provider is distinct from p_expected_provider
    or v_job.channel is distinct from p_expected_channel
    or v_job.account_id is distinct from p_expected_account_id
  then raise exception 'write_conflict'; end if;

  if p_action = 'submit' and v_job.status = 'draft' then
    v_status := 'pending_approval';
  elsif p_action = 'approve' and v_job.status = 'pending_approval' then
    if jsonb_typeof(v_job.payload->'text') is distinct from 'string'
      or length(trim(v_job.payload->>'text')) = 0
      or v_job.payload->>'locale' is null or v_job.payload->>'locale' not in ('es','en')
      or v_job.payload->'media' is distinct from '[]'::jsonb
      or v_job.due_at <= now()
    then raise exception 'unsafe_approval'; end if;
    v_status := 'approved';
  elsif p_action = 'reject' and v_job.status = 'pending_approval' then
    v_status := 'draft';
  elsif p_action = 'schedule' and v_job.status = 'approved'
    and v_job.approved_by is not null
    and v_job.approved_revision = v_job.revision
    and v_job.due_at > now()
  then
    v_status := 'scheduled';
  else
    raise exception 'invalid_state'; end if;

  update nara.publication_jobs j
  set status = v_status,
      approved_by = case when p_action = 'approve' then p_actor
        when p_action in ('submit','reject') then null else j.approved_by end,
      approved_revision = case when p_action = 'approve' then j.revision
        when p_action in ('submit','reject') then null else j.approved_revision end,
      approved_at = case when p_action = 'approve' then p_at
        when p_action in ('submit','reject') then null else j.approved_at end,
      updated_at = p_at
  where j.id = p_job;

  insert into nara.publication_audit_events (
    job_id,actor_id,event_type,old_status,new_status,revision,metadata
  ) values (p_job,p_actor,p_action,v_job.status,v_status,v_job.revision,
    pg_catalog.jsonb_build_object(
      'content_hash',v_job.content_hash,
      'provider',v_job.provider,
      'channel',v_job.channel,
      'account_id',v_job.account_id,
      'due_at',v_job.due_at
    ));
  return v_status;
end $$;

-- The legacy entrypoint lacks full-field comparisons. Deny it to runtime clients.
revoke execute on function public.nara_queue_owner_transition(uuid,uuid,text,integer,text,timestamptz)
  from service_role;
revoke all on function public.nara_queue_owner_transition_guarded(
  uuid,uuid,text,integer,text,text,timestamptz,text,text,text,timestamptz
) from public, anon, authenticated;
grant execute on function public.nara_queue_owner_transition_guarded(
  uuid,uuid,text,integer,text,text,timestamptz,text,text,text,timestamptz
) to service_role;
