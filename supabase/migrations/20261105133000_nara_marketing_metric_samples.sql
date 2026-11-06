-- Private, append-only provider metric snapshots for Nara's editorial ranking.
-- Readable only through an owner-guarded RPC. No browser ingestion endpoint.
create table if not exists nara.marketing_metric_samples (
  id uuid primary key default gen_random_uuid(),
  workspace_id text not null default 'garciloga-marketing'
    check (workspace_id = 'garciloga-marketing'),
  provider text not null check (provider in ('buffer','metricool')),
  channel text not null check (channel in ('linkedin','facebook','instagram','tiktok')),
  account_identity text not null check (account_identity ~ '^[a-z0-9:_-]{3,120}$'),
  external_post_id text not null check (length(trim(external_post_id)) between 1 and 200),
  topic text not null check (topic in ('decisions','teams','growth','talent')),
  impressions bigint not null check (impressions >= 0),
  interactions bigint not null check (interactions >= 0 and interactions <= impressions),
  observed_at timestamptz not null,
  collected_at timestamptz not null default now(),
  source_reference text not null check (length(trim(source_reference)) between 3 and 500),
  constraint nara_metric_account_channel_match
    check (left(account_identity,length(channel)+1)=channel||':'),
  unique (provider,account_identity,external_post_id,observed_at)
);
create index if not exists nara_marketing_metric_recent_idx
  on nara.marketing_metric_samples (workspace_id, observed_at desc);

alter table nara.marketing_metric_samples enable row level security;
revoke all on nara.marketing_metric_samples from public,anon,authenticated;
grant select,insert on nara.marketing_metric_samples to service_role;

-- Immutable: observed historic snapshots must never be rewritten as improved results.
create or replace function nara.marketing_metric_immutable()
returns trigger language plpgsql set search_path = '' as $$
begin
  raise exception 'marketing_metric_sample_immutable';
end $$;
drop trigger if exists nara_metric_block_mutations on nara.marketing_metric_samples;
create trigger nara_metric_block_mutations
  before update or delete on nara.marketing_metric_samples
  for each row execute function nara.marketing_metric_immutable();

create or replace function public.nara_queue_owner_metric_samples(
  p_actor uuid, p_limit integer default 100
)
returns table (
  provider text,
  channel text,
  account_identity text,
  topic text,
  impressions bigint,
  interactions bigint,
  observed_at timestamptz,
  external_post_id text
)
language plpgsql security invoker set search_path = '' as $$
begin
  if p_actor is null or not exists (
    select 1 from public.profiles p
    where p.id = p_actor and p.role='owner' and p.status='active'
  ) then raise exception 'owner_required'; end if;
  if p_limit is null or p_limit not between 1 and 200
  then raise exception 'invalid_limit'; end if;
  return query select s.provider,s.channel,s.account_identity,s.topic,
    s.impressions,s.interactions,s.observed_at,s.external_post_id
  from nara.marketing_metric_samples s
  where s.workspace_id='garciloga-marketing'
    and s.observed_at <= now()
    and s.observed_at >= now() - interval '30 days'
  order by s.observed_at desc,s.id desc
  limit p_limit;
end $$;

revoke all on function public.nara_queue_owner_metric_samples(uuid,integer)
  from public,anon,authenticated;
grant execute on function public.nara_queue_owner_metric_samples(uuid,integer)
  to service_role;
