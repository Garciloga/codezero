-- Exposed RPC entry points use SECURITY INVOKER, not SECURITY DEFINER.
-- Only service_role may execute. Backend must verify user session, owner role,
-- CSRF origin, rate limits and the feature flag before calling.
create or replace function public.nara_queue_owner_list(p_actor uuid, p_limit integer default 50)
returns table (
  id uuid, workspace_id text, channel text, account_id text, account_identity text, provider text,
  revision integer, status text, due_at timestamptz, approved_at timestamptz,
  attempts integer, created_at timestamptz, preview_text text, content_hash text, locale text, media_count integer
)
language plpgsql security invoker set search_path = '' as $$
begin
  if not exists (
    select 1 from public.profiles p
    where p.id = p_actor and p.role = 'owner' and p.status = 'active'
  ) then raise exception 'owner_required'; end if;
  if p_limit < 1 or p_limit > 100 then raise exception 'invalid_limit'; end if;
  return query
    select j.id,j.workspace_id,j.channel,j.account_id,j.account_identity,j.provider,
      j.revision,j.status,j.due_at,j.approved_at,j.attempts,j.created_at,
      j.payload->>'text',j.content_hash,j.payload->>'locale',
      case when jsonb_typeof(j.payload->'media') = 'array' then jsonb_array_length(j.payload->'media') else 0 end
    from nara.publication_jobs j
    where j.workspace_id = 'garciloga-marketing'
    order by j.created_at desc, j.id desc limit p_limit;
end $$;

create or replace function public.nara_queue_owner_transition(
 p_actor uuid, p_job uuid, p_action text, p_expected_revision integer,
 p_expected_status text, p_at timestamptz default now()
)
returns text
language plpgsql security invoker set search_path = '' as $$
declare
  v_job nara.publication_jobs%rowtype;
  v_status text;
begin
  if not exists (
    select 1 from public.profiles p
    where p.id = p_actor and p.role = 'owner' and p.status = 'active'
  ) then raise exception 'owner_required'; end if;
  if p_action not in ('submit','approve','reject','schedule') or p_at is null
    then raise exception 'invalid_action'; end if;

  select * into v_job from nara.publication_jobs j
    where j.id = p_job and j.workspace_id = 'garciloga-marketing' for update;
  if not found then raise exception 'not_found'; end if;
  if v_job.revision is distinct from p_expected_revision
      or v_job.status is distinct from p_expected_status then
    raise exception 'write_conflict';
  end if;
  if p_action = 'submit' and v_job.status = 'draft' then
    v_status := 'pending_approval';
  elsif p_action = 'approve' and v_job.status = 'pending_approval'
      and jsonb_typeof(v_job.payload->'text') = 'string'
      and length(trim(v_job.payload->>'text')) > 0
      and v_job.payload->>'locale' in ('es','en')
      and v_job.payload->'media' = '[]'::jsonb then
    v_status := 'approved';
  elsif p_action = 'reject' and v_job.status = 'pending_approval' then
    v_status := 'draft';
  elsif p_action = 'schedule' and v_job.status = 'approved'
      and v_job.approved_by is not null
      and v_job.approved_revision = v_job.revision
      and v_job.due_at > p_at then
    v_status := 'scheduled';
  else
    raise exception 'invalid_state';
  end if;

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

  insert into nara.publication_audit_events
    (job_id, actor_id, event_type, old_status, new_status, revision)
  values (p_job,p_actor,p_action,v_job.status,v_status,v_job.revision);
  return v_status;
end $$;

revoke all on function public.nara_queue_owner_list(uuid,integer) from public, anon, authenticated;
revoke all on function public.nara_queue_owner_transition(uuid,uuid,text,integer,text,timestamptz) from public, anon, authenticated;
grant execute on function public.nara_queue_owner_list(uuid,integer) to service_role;
grant execute on function public.nara_queue_owner_transition(uuid,uuid,text,integer,text,timestamptz) to service_role;
