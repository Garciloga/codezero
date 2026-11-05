-- Optional zero-API-fee bridge for observations obtained by the already
-- connected ChatGPT provider tools. This is ATTESTED DATA, never an
-- independent provider-verified delivery receipt or publication authority.
create table if not exists nara.connector_observations (
  id uuid primary key default gen_random_uuid(),
  workspace_id text not null default 'garciloga-marketing'
    check (workspace_id='garciloga-marketing'),
  owner_id uuid not null,
  provider text not null check (provider in ('buffer','metricool')),
  channel text not null check (channel in ('linkedin','facebook','instagram','tiktok')),
  account_identity text not null check (account_identity ~ '^[a-z0-9:_-]{3,120}$'),
  external_post_id text not null
    check (length(trim(external_post_id)) between 1 and 200),
  remote_label text not null
    check (remote_label in ('PENDING','SCHEDULED','SENDING','SENT','PUBLISHED',
      'ERROR','FAILED','DRAFT','CANCELLED','scheduled','sending','sent',
      'error','draft','needs_approval')),
  reported_text text,
  due_at timestamptz,
  observed_at timestamptz not null,
  source_run_id text not null check (source_run_id ~ '^[a-zA-Z0-9:_-]{8,128}$'),
  source_reference text not null
    check (length(trim(source_reference)) between 15 and 512),
  provenance text not null default 'chatgpt_connector_attested'
    check (provenance='chatgpt_connector_attested'),
  recorded_at timestamptz not null default now(),
  constraint connector_identity_matches_channel
    check (left(account_identity,length(channel)+1)=channel||':'),
  constraint connector_observation_unique
    unique(provider,account_identity,external_post_id,observed_at)
);
create index if not exists nara_connector_recent_idx
  on nara.connector_observations (workspace_id,observed_at desc);
alter table nara.connector_observations enable row level security;
revoke all on nara.connector_observations from public,anon,authenticated;
grant select,insert on nara.connector_observations to service_role;
drop trigger if exists nara_connector_observations_immutable
  on nara.connector_observations;
create trigger nara_connector_observations_immutable before update or delete
  on nara.connector_observations for each row
  execute function nara.reject_record_mutation();

create or replace function public.nara_record_connector_observations(
  p_actor uuid,p_source_run_id text,p_observations jsonb
) returns integer
language plpgsql security invoker set search_path='' as $$
declare
  v jsonb;
  v_observed timestamptz;
  v_due timestamptz;
  v_id text;
  v_channel text;
  v_identity text;
  v_provider text;
  v_label text;
  v_text text;
  v_reference text;
  v_rowcount integer;
  v_written integer:=0;
begin
  if p_actor is null or not exists(
    select 1 from public.profiles p
    where p.id=p_actor and p.role='owner' and p.status='active'
  ) then raise exception 'owner_required'; end if;
  if p_source_run_id is null or
      p_source_run_id !~ '^[a-zA-Z0-9:_-]{8,128}$'
      or p_observations is null or
      jsonb_typeof(p_observations) is distinct from 'array' or
      jsonb_array_length(p_observations)>60
  then raise exception 'invalid_connector_batch'; end if;
  for v in select value from pg_catalog.jsonb_array_elements(p_observations) loop
    if jsonb_typeof(v) is distinct from 'object' or
       jsonb_typeof(v->'observedAt') is distinct from 'string' or
       (v ? 'dueAt' and v->'dueAt'<>'null'::jsonb and
         jsonb_typeof(v->'dueAt') is distinct from 'string')
    then raise exception 'invalid_connector_observation'; end if;
    v_provider:=v->>'provider';
    v_channel:=v->>'channel';
    v_identity:=v->>'accountIdentity';
    v_id:=v->>'externalId';
    v_label:=v->>'remoteStatus';
    v_text:=v->>'text';
    v_reference:=v->>'sourceReference';
    if v_provider not in ('buffer','metricool') or
       v_channel not in ('linkedin','facebook','instagram','tiktok') or
       v_identity is null or v_identity !~ '^[a-z0-9:_-]{3,120}$' or
       left(v_identity,length(v_channel)+1)<>v_channel||':' or
       v_id is null or length(trim(v_id)) not between 1 and 200 or
       v_label not in ('PENDING','SCHEDULED','SENDING','SENT','PUBLISHED',
         'ERROR','FAILED','DRAFT','CANCELLED','scheduled','sending',
         'sent','error','draft','needs_approval') or
       (v_text is not null and length(v_text)>5000) or
       v_reference is null or length(trim(v_reference)) not between 15 and 512
    then raise exception 'invalid_connector_observation'; end if;
    v_observed:=(v->>'observedAt')::timestamptz;
    v_due:=nullif(v->>'dueAt','')::timestamptz;
    if v_observed>now()+interval '1 minute' or
       v_observed<now()-interval '30 days'
    then raise exception 'connector_evidence_stale'; end if;
    insert into nara.connector_observations(
      owner_id,provider,channel,account_identity,external_post_id,
      remote_label,reported_text,due_at,observed_at,source_run_id,source_reference
    ) values (
      p_actor,v_provider,v_channel,v_identity,v_id,
      v_label,v_text,v_due,v_observed,p_source_run_id,v_reference
    )
    on conflict (provider,account_identity,external_post_id,observed_at)
      do nothing;
    get diagnostics v_rowcount=row_count;
    v_written:=v_written+v_rowcount;
  end loop;
  return v_written;
end $$;
revoke all on function public.nara_record_connector_observations(uuid,text,jsonb)
  from public,anon,authenticated;
grant execute on function public.nara_record_connector_observations(uuid,text,jsonb)
  to service_role;

create or replace function public.nara_connector_owner_latest(
  p_actor uuid,p_limit integer default 50
)
returns table(
  provider text,channel text,account_identity text,
  external_post_id text,remote_label text,reported_text text,
  due_at timestamptz,observed_at timestamptz,provenance text
)
language plpgsql security invoker set search_path='' as $$
begin
  if p_actor is null or not exists(
    select 1 from public.profiles p
    where p.id=p_actor and p.role='owner' and p.status='active'
  ) then raise exception 'owner_required'; end if;
  if p_limit is null or p_limit not between 1 and 100
  then raise exception 'invalid_limit'; end if;
  return query select x.provider,x.channel,x.account_identity,
    x.external_post_id,x.remote_label,x.reported_text,
    x.due_at,x.observed_at,x.provenance
  from (
    select distinct on (s.provider,s.account_identity,s.external_post_id)
      s.provider,s.channel,s.account_identity,s.external_post_id,
      s.remote_label,s.reported_text,s.due_at,s.observed_at,s.provenance,
      s.id
    from nara.connector_observations s
    where s.workspace_id='garciloga-marketing'
      and s.owner_id=p_actor and s.observed_at<=now()
      and s.observed_at>=now()-interval '14 days'
    order by s.provider,s.account_identity,s.external_post_id,
      s.observed_at desc,s.id desc
  ) x
  order by x.observed_at desc,x.id desc limit p_limit;
end $$;
revoke all on function public.nara_connector_owner_latest(uuid,integer)
 from public,anon,authenticated;
grant execute on function public.nara_connector_owner_latest(uuid,integer)
 to service_role;
