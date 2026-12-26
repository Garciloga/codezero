-- Standing owner delegation for zero-spend, organic-only Nara marketing.
-- Does NOT publish or call Buffer/Metricool. Default OFF.
create table if not exists nara.marketing_autonomy_policy (
  workspace_id text primary key check (workspace_id = 'garciloga-marketing'),
  owner_id uuid not null,
  enabled boolean not null default false,
  max_posts_per_day integer not null default 2 check (max_posts_per_day between 1 and 6),
  allowed_channels text[] not null default array['linkedin','facebook','instagram','tiktok']::text[],
  revision bigint not null default 1 check (revision > 0),
  paid_spend_allowed boolean not null default false check (paid_spend_allowed = false),
  updated_at timestamptz not null default now(),
  constraint valid_autonomous_channels check (
    cardinality(allowed_channels) between 1 and 4
    and allowed_channels <@ array['linkedin','facebook','instagram','tiktok']::text[]
  )
);
alter table nara.marketing_autonomy_policy enable row level security;
revoke all on nara.marketing_autonomy_policy from public, anon, authenticated;
grant select, insert, update on nara.marketing_autonomy_policy to service_role;

-- Preserve existing manual approval compatibility, distinguish standing delegation.
alter table nara.publication_jobs
  add column if not exists authorization_source text not null default 'per_post'
    check (authorization_source in ('per_post','standing_policy'));
alter table nara.publication_jobs
  add column if not exists autonomy_policy_revision bigint;
alter table nara.publication_jobs
  add constraint nara_autonomy_policy_link check (
    (authorization_source = 'per_post' and autonomy_policy_revision is null)
    or (authorization_source = 'standing_policy' and autonomy_policy_revision is not null)
  );

create or replace function public.nara_queue_owner_get_autonomy(p_actor uuid)
returns table (
  enabled boolean, max_posts_per_day integer,
  allowed_channels text[], policy_revision bigint, paid_spend_allowed boolean
)
language plpgsql security invoker set search_path = '' as $$
begin
  if p_actor is null or not exists (select 1 from public.profiles p
    where p.id = p_actor and p.role='owner' and p.status='active')
  then raise exception 'owner_required'; end if;
  return query
    select p.enabled,p.max_posts_per_day,p.allowed_channels,p.revision,p.paid_spend_allowed
    from nara.marketing_autonomy_policy p
    where p.workspace_id='garciloga-marketing' and p.owner_id=p_actor;
end $$;

-- One-time standing authorization, revocable without reviewing each post.
-- Revision check rejects concurrent policy edits. No spend authorizations exist.
create or replace function public.nara_queue_owner_set_autonomy(
  p_actor uuid, p_enabled boolean, p_max_daily integer,
  p_channels text[], p_expected_revision bigint
)
returns bigint
language plpgsql security invoker set search_path = '' as $$
declare
  v_current nara.marketing_autonomy_policy%rowtype;
  v_version bigint;
begin
  if p_actor is null or not exists (select 1 from public.profiles p
    where p.id = p_actor and p.role='owner' and p.status='active')
  then raise exception 'owner_required'; end if;
  if p_enabled is null or p_max_daily is null or p_max_daily not between 1 and 6
     or p_channels is null or cardinality(p_channels) not between 1 and 4
     or p_channels <@ array['linkedin','facebook','instagram','tiktok']::text[] is not true
     or exists(select 1 from unnest(p_channels) u where u is null)
     or cardinality(p_channels) <> (select count(distinct c) from unnest(p_channels) c)
  then raise exception 'invalid_policy'; end if;

  -- Lock workspace-wide policy row. A missing row is initialized disabled unless
  -- this is an explicitly owner-authorized configuration call.
  select * into v_current from nara.marketing_autonomy_policy p
    where p.workspace_id='garciloga-marketing' for update;
  if not found then
    if p_expected_revision is not null then raise exception 'write_conflict'; end if;
    insert into nara.marketing_autonomy_policy
      (workspace_id,owner_id,enabled,max_posts_per_day,allowed_channels)
    values ('garciloga-marketing',p_actor,p_enabled,p_max_daily,p_channels);
    v_version := 1;
  else
    if v_current.owner_id <> p_actor or v_current.revision is distinct from p_expected_revision
    then raise exception 'write_conflict'; end if;
    update nara.marketing_autonomy_policy p
      set enabled=p_enabled,max_posts_per_day=p_max_daily,allowed_channels=p_channels,
        revision=p.revision+1,updated_at=now()
      where p.workspace_id='garciloga-marketing'
    returning p.revision into v_version;
  end if;
  return v_version;
end $$;

-- This internal transition replaces owner approval *per post* with a standing policy.
-- It reserves a daily slot and audits the automatic decision, but never sends media.
create or replace function public.nara_queue_autonomous_schedule(p_job uuid)
returns boolean
language plpgsql security invoker set search_path = '' as $$
declare
  v_policy nara.marketing_autonomy_policy%rowtype;
  v_job nara.publication_jobs%rowtype;
  v_approved_today bigint;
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
      and j.authorization_source='standing_policy'
      and j.status not in ('cancelled','failed')
      and (j.due_at at time zone 'America/Mexico_City')::date =
          (v_job.due_at at time zone 'America/Mexico_City')::date;

  if v_approved_today >= v_policy.max_posts_per_day then return false; end if;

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

revoke all on function public.nara_queue_owner_get_autonomy(uuid)
  from public, anon, authenticated;
revoke all on function public.nara_queue_owner_set_autonomy(uuid,boolean,integer,text[],bigint)
  from public, anon, authenticated;
revoke all on function public.nara_queue_autonomous_schedule(uuid)
  from public, anon, authenticated;
grant execute on function public.nara_queue_owner_get_autonomy(uuid) to service_role;
grant execute on function public.nara_queue_owner_set_autonomy(uuid,boolean,integer,text[],bigint)
  to service_role;
grant execute on function public.nara_queue_autonomous_schedule(uuid) to service_role;
