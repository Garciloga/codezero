-- Draft authoring is service-only and human-owner gated.
-- A draft is NEVER approved by creation or edit; scheduling remains separate.
create or replace function public.nara_queue_owner_save_draft(
  p_actor uuid,
  p_job uuid,
  p_expected_revision integer,
  p_expected_status text,
  p_workspace_id text,
  p_channel text,
  p_account_id text,
  p_account_identity text,
  p_provider text,
  p_payload jsonb,
  p_content_hash text,
  p_due_at timestamptz
)
returns uuid
language plpgsql security invoker set search_path = '' as $$
declare
  v_job nara.publication_jobs%rowtype;
  v_id uuid;
  v_next_status text;
begin
  if not exists (select 1 from public.profiles p
    where p.id = p_actor and p.role = 'owner' and p.status = 'active'
  ) then raise exception 'owner_required'; end if;
  if p_workspace_id is distinct from 'garciloga-marketing' then raise exception 'invalid_workspace'; end if;
  if p_provider is null or p_provider not in ('buffer', 'metricool')
    or p_channel is null or p_channel not in ('linkedin', 'facebook', 'instagram', 'tiktok')
    or p_account_id is null or p_account_id !~ '^[A-Za-z0-9:_-]{3,120}
    or p_content_hash is null or p_content_hash !~ '^[a-f0-9]{64}$'
    then raise exception 'invalid_target'; end if;
  if p_payload is null or jsonb_typeof(p_payload) <> 'object'
    or jsonb_typeof(p_payload->'text') <> 'string'
    or length(trim(p_payload->>'text')) not between 1 and 5000
    or p_payload->>'locale' is null or p_payload->>'locale' not in ('es', 'en')
    or p_payload->'media' is distinct from '[]'::jsonb
    then raise exception 'invalid_payload'; end if;
  if p_due_at is null or p_due_at < now() + interval '1 minute'
    or p_due_at > now() + interval '366 days' then raise exception 'invalid_date'; end if;

  if p_job is null then
    if p_expected_revision is not null or p_expected_status is not null
      then raise exception 'invalid_create_preconditions'; end if;
    insert into nara.publication_jobs
      (workspace_id, channel, account_id, account_identity, provider, payload, content_hash, due_at, status)
    values (p_workspace_id,p_channel,p_account_id,p_account_identity,p_provider,p_payload,p_content_hash,p_due_at,'draft')
    returning id into v_id;
    insert into nara.publication_audit_events
      (job_id, actor_id, event_type, old_status, new_status, revision)
    values (v_id,p_actor,'draft_created',null,'draft',1);
    return v_id;
  end if;

  select * into v_job from nara.publication_jobs j where j.id = p_job for update;
  if not found or v_job.workspace_id is distinct from p_workspace_id
    then raise exception 'not_found'; end if;
  if v_job.revision is distinct from p_expected_revision
    or v_job.status is distinct from p_expected_status
    then raise exception 'write_conflict'; end if;
  if v_job.status not in ('draft','pending_approval','approved','scheduled')
    then raise exception 'immutable_job'; end if;
  v_next_status := case when v_job.status = 'draft' then 'draft' else 'pending_approval' end;

  update nara.publication_jobs j
    set channel = p_channel, account_id = p_account_id, account_identity = p_account_identity, provider = p_provider,
      payload = p_payload, content_hash = p_content_hash, due_at = p_due_at,
      revision = j.revision + 1, status = v_next_status,
      approved_revision = null, approved_by = null, approved_at = null,
      next_attempt_at = null, updated_at = now()
    where j.id = p_job;
  insert into nara.publication_audit_events
    (job_id, actor_id, event_type, old_status, new_status, revision)
  values (p_job,p_actor,'draft_revised',v_job.status,v_next_status,v_job.revision + 1);
  return p_job;
end $$;

revoke all on function public.nara_queue_owner_save_draft(
  uuid,uuid,integer,text,text,text,text,text,text,jsonb,text,timestamptz
) from public, anon, authenticated;
grant execute on function public.nara_queue_owner_save_draft(
  uuid,uuid,integer,text,text,text,text,text,jsonb,text,timestamptz
) to service_role;

    or p_account_identity is null or p_account_identity !~ '^[a-z0-9:_-]{3,120}
    or p_content_hash is null or p_content_hash !~ '^[a-f0-9]{64}$'
    then raise exception 'invalid_target'; end if;
  if p_payload is null or jsonb_typeof(p_payload) <> 'object'
    or jsonb_typeof(p_payload->'text') <> 'string'
    or length(trim(p_payload->>'text')) not between 1 and 5000
    or p_payload->>'locale' is null or p_payload->>'locale' not in ('es', 'en')
    or p_payload->'media' is distinct from '[]'::jsonb
    then raise exception 'invalid_payload'; end if;
  if p_due_at is null or p_due_at < now() + interval '1 minute'
    or p_due_at > now() + interval '366 days' then raise exception 'invalid_date'; end if;

  if p_job is null then
    if p_expected_revision is not null or p_expected_status is not null
      then raise exception 'invalid_create_preconditions'; end if;
    insert into nara.publication_jobs
      (workspace_id, channel, account_id, provider, payload, content_hash, due_at, status)
    values (p_workspace_id,p_channel,p_account_id,p_provider,p_payload,p_content_hash,p_due_at,'draft')
    returning id into v_id;
    insert into nara.publication_audit_events
      (job_id, actor_id, event_type, old_status, new_status, revision)
    values (v_id,p_actor,'draft_created',null,'draft',1);
    return v_id;
  end if;

  select * into v_job from nara.publication_jobs j where j.id = p_job for update;
  if not found or v_job.workspace_id is distinct from p_workspace_id
    then raise exception 'not_found'; end if;
  if v_job.revision is distinct from p_expected_revision
    or v_job.status is distinct from p_expected_status
    then raise exception 'write_conflict'; end if;
  if v_job.status not in ('draft','pending_approval','approved','scheduled')
    then raise exception 'immutable_job'; end if;
  v_next_status := case when v_job.status = 'draft' then 'draft' else 'pending_approval' end;

  update nara.publication_jobs j
    set channel = p_channel, account_id = p_account_id, provider = p_provider,
      payload = p_payload, content_hash = p_content_hash, due_at = p_due_at,
      revision = j.revision + 1, status = v_next_status,
      approved_revision = null, approved_by = null, approved_at = null,
      next_attempt_at = null, updated_at = now()
    where j.id = p_job;
  insert into nara.publication_audit_events
    (job_id, actor_id, event_type, old_status, new_status, revision)
  values (p_job,p_actor,'draft_revised',v_job.status,v_next_status,v_job.revision + 1);
  return p_job;
end $$;

revoke all on function public.nara_queue_owner_save_draft(
  uuid,uuid,integer,text,text,text,text,text,jsonb,text,timestamptz
) from public, anon, authenticated;
grant execute on function public.nara_queue_owner_save_draft(
  uuid,uuid,integer,text,text,text,text,text,jsonb,text,timestamptz
) to service_role;

    or p_content_hash is null or p_content_hash !~ '^[a-f0-9]{64}$'
    then raise exception 'invalid_target'; end if;
  if p_payload is null or jsonb_typeof(p_payload) <> 'object'
    or jsonb_typeof(p_payload->'text') <> 'string'
    or length(trim(p_payload->>'text')) not between 1 and 5000
    or p_payload->>'locale' is null or p_payload->>'locale' not in ('es', 'en')
    or p_payload->'media' is distinct from '[]'::jsonb
    then raise exception 'invalid_payload'; end if;
  if p_due_at is null or p_due_at < now() + interval '1 minute'
    or p_due_at > now() + interval '366 days' then raise exception 'invalid_date'; end if;

  if p_job is null then
    if p_expected_revision is not null or p_expected_status is not null
      then raise exception 'invalid_create_preconditions'; end if;
    insert into nara.publication_jobs
      (workspace_id, channel, account_id, provider, payload, content_hash, due_at, status)
    values (p_workspace_id,p_channel,p_account_id,p_provider,p_payload,p_content_hash,p_due_at,'draft')
    returning id into v_id;
    insert into nara.publication_audit_events
      (job_id, actor_id, event_type, old_status, new_status, revision)
    values (v_id,p_actor,'draft_created',null,'draft',1);
    return v_id;
  end if;

  select * into v_job from nara.publication_jobs j where j.id = p_job for update;
  if not found or v_job.workspace_id is distinct from p_workspace_id
    then raise exception 'not_found'; end if;
  if v_job.revision is distinct from p_expected_revision
    or v_job.status is distinct from p_expected_status
    then raise exception 'write_conflict'; end if;
  if v_job.status not in ('draft','pending_approval','approved','scheduled')
    then raise exception 'immutable_job'; end if;
  v_next_status := case when v_job.status = 'draft' then 'draft' else 'pending_approval' end;

  update nara.publication_jobs j
    set channel = p_channel, account_id = p_account_id, provider = p_provider,
      payload = p_payload, content_hash = p_content_hash, due_at = p_due_at,
      revision = j.revision + 1, status = v_next_status,
      approved_revision = null, approved_by = null, approved_at = null,
      next_attempt_at = null, updated_at = now()
    where j.id = p_job;
  insert into nara.publication_audit_events
    (job_id, actor_id, event_type, old_status, new_status, revision)
  values (p_job,p_actor,'draft_revised',v_job.status,v_next_status,v_job.revision + 1);
  return p_job;
end $$;

revoke all on function public.nara_queue_owner_save_draft(
  uuid,uuid,integer,text,text,text,text,text,jsonb,text,timestamptz
) from public, anon, authenticated;
grant execute on function public.nara_queue_owner_save_draft(
  uuid,uuid,integer,text,text,text,text,text,jsonb,text,timestamptz
) to service_role;
