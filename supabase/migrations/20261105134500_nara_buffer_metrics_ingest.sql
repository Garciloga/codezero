-- Service-only, append-only ingestion of VERIFIED Buffer metrics.
-- Input must come from a trusted server fetch of the fixed official API endpoint.
-- Browser clients have no EXECUTE grant and cannot forge analytics here.
create or replace function public.nara_record_buffer_metric_samples(
  p_account_identity text, p_records jsonb
)
returns integer
language plpgsql security invoker set search_path = '' as $$
declare
  v_record jsonb;
  v_inserted integer := 0;
  v_count integer;
  v_observed timestamptz;
  v_impressions bigint;
  v_interactions bigint;
  v_id text;
  v_topic text;
begin
  if p_account_identity is null or
    p_account_identity !~ '^linkedin:[a-z0-9:_-]{1,110}$'
    or p_records is null or jsonb_typeof(p_records) is distinct from 'array'
    or jsonb_array_length(p_records) > 50
  then raise exception 'invalid_buffer_ingestion'; end if;

  for v_record in select value from jsonb_array_elements(p_records) loop
    v_id := v_record->>'external_post_id';
    v_topic := v_record->>'topic';
    if jsonb_typeof(v_record) is distinct from 'object'
      or v_id is null or length(trim(v_id)) not between 1 and 200
      or v_topic not in ('decisions','teams','growth','talent')
      or jsonb_typeof(v_record->'impressions') is distinct from 'number'
      or jsonb_typeof(v_record->'interactions') is distinct from 'number'
      or (v_record->>'impressions') !~ '^[0-9]{1,10}$'
      or (v_record->>'interactions') !~ '^[0-9]{1,10}$'
      or jsonb_typeof(v_record->'observed_at') is distinct from 'string'
    then raise exception 'invalid_buffer_metric'; end if;

    v_observed := (v_record->>'observed_at')::timestamptz;
    v_impressions := (v_record->>'impressions')::bigint;
    v_interactions := (v_record->>'interactions')::bigint;
    if v_observed < now()-interval '30 days'
      or v_observed > now()+interval '1 minute'
      or v_impressions > 1000000000 or v_interactions > v_impressions
    then raise exception 'invalid_buffer_metric'; end if;

    insert into nara.marketing_metric_samples (
      workspace_id,provider,channel,account_identity,
      external_post_id,topic,impressions,interactions,
      observed_at,source_reference
    ) values (
      'garciloga-marketing','buffer','linkedin',p_account_identity,
      v_id,v_topic,v_impressions,v_interactions,
      v_observed,'buffer:post:'||v_id
    )
    on conflict (provider,account_identity,external_post_id,observed_at)
      do nothing;
    get diagnostics v_count = row_count;
    v_inserted := v_inserted + v_count;
  end loop;
  return v_inserted;
end $$;

revoke all on function public.nara_record_buffer_metric_samples(text,jsonb)
  from public,anon,authenticated;
grant execute on function public.nara_record_buffer_metric_samples(text,jsonb)
  to service_role;

-- A post may have multiple daily snapshots. Rank each post only once using
-- its most recent verified observation, rather than summing historic snapshots.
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
  return query select d.provider,d.channel,d.account_identity,d.topic,
    d.impressions,d.interactions,d.observed_at,d.external_post_id
  from (
    select distinct on (s.provider,s.account_identity,s.external_post_id)
      s.provider,s.channel,s.account_identity,s.topic,
      s.impressions,s.interactions,s.observed_at,s.external_post_id,s.id
    from nara.marketing_metric_samples s
    where s.workspace_id='garciloga-marketing'
      and s.observed_at <= now()
      and s.observed_at >= now()-interval '30 days'
    order by s.provider,s.account_identity,s.external_post_id,
      s.observed_at desc,s.id desc
  ) d
  order by d.observed_at desc,d.id desc
  limit p_limit;
end $$;

revoke all on function public.nara_queue_owner_metric_samples(uuid,integer)
  from public,anon,authenticated;
grant execute on function public.nara_queue_owner_metric_samples(uuid,integer)
  to service_role;
