-- Weekly organization-wide cap: 3 organic jobs in CDMX local week.
-- Do not count the same job against daily quota when editing and reauthorizing it.
create or replace function public.nara_queue_autonomous_schedule(p_job uuid)
returns boolean
language plpgsql security invoker set search_path = '' as $$
declare
  v_policy nara.marketing_autonomy_policy%rowtype;
  v_job nara.publication_jobs%rowtype;
  v_approved_today bigint;
  v_approved_week bigint;
begin
  select * into v_policy from nara.marketing_autonomy_policy p
    where p.workspace_id='garciloga-marketing' for update;
  if not found or not v_policy.enabled or v_policy.paid_spend_allowed then return false; end if;
  if not exists (select 1 from public.profiles pr where pr.id=v_policy.owner_id
    and pr.role='owner' and pr.status='active') then return false; end if;

  select * into v_job from nara.publication_jobs j
    where j.id=p_job and j.workspace_id=v_policy.workspace_id for update;
  if not found or v_job.status not in ('draft','pending_approval')
     or v_job.attempts <> 0 or v_job.proof_id is not null
     or v_job.claim_token is not null or v_job.dispatch_key is not null
     or v_job.channel <> all(v_policy.allowed_channels)
     or v_job.due_at < now()+interval '1 minute'
     or jsonb_typeof(v_job.payload->'text') is distinct from 'string'
     or length(trim(v_job.payload->>'text')) not between 1 and 5000
     or v_job.payload->>'locale' not in ('es','en')
     or v_job.payload->'media' is distinct from '[]'::jsonb
     or v_job.payload ? 'paid_promotion'
  then return false; end if;

  select count(*) into v_approved_today
    from nara.publication_jobs j
    where j.workspace_id=v_policy.workspace_id
      and j.id <> v_job.id -- editing an existing autonomous slot must not count twice
      and j.authorization_source='standing_policy'
      and j.status not in ('cancelled','failed')
      and (j.due_at at time zone 'America/Mexico_City')::date =
          (v_job.due_at at time zone 'America/Mexico_City')::date;

  if v_approved_today >= v_policy.max_posts_per_day then return false; end if;

  -- Absolute global cap: at most 3 organic jobs per CDMX calendar week.
  -- The existing ChatGPT autopilot also has this cap; never count this
  -- internal queue as a full remote-provider inventory.
  select count(*) into v_approved_week
    from nara.publication_jobs j
    where j.workspace_id = v_policy.workspace_id
      and j.id <> v_job.id
      and j.authorization_source = 'standing_policy'
      and j.status <> 'cancelled'
      and date_trunc('week',j.due_at at time zone 'America/Mexico_City') =
          date_trunc('week',v_job.due_at at time zone 'America/Mexico_City');
  if v_approved_week >= 3 then return false; end if;

  update nara.publication_jobs j set
    status='scheduled',
    approved_revision=j.revision,
    approved_by=v_policy.owner_id, -- standing policy grantor, NOT a per-post approver
    approved_at=now(),
    authorization_source='standing_policy',
    autonomy_policy_revision=v_policy.revision,
    updated_at=now()
    where j.id=v_job.id;
  insert into nara.publication_audit_events
    (job_id,actor_id,event_type,old_status,new_status,revision,metadata)
  values (v_job.id,null,'autonomous_policy_scheduled',v_job.status,'scheduled',
    v_job.revision,pg_catalog.jsonb_build_object(
      'delegated_by_owner',v_policy.owner_id,'policy_revision',v_policy.revision,
      'organic_only',true,'content_hash',v_job.content_hash
    ));
  return true;
end $$;
