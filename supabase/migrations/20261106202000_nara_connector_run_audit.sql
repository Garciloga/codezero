-- F5-14: owner-only read-side audit of stored connector observation batches.
-- A run ID is a DECLARATION from the attestation bridge, NOT proof that an
-- automation ran or that either provider inventory is complete.
-- No writes, scheduling, publication, spending, or executor changes.
create or replace function public.nara_connector_owner_runs(
  p_actor uuid,p_limit integer default 12
) returns table(
  source_run_id text,
  first_observed_at timestamptz,
  last_observed_at timestamptz,
  last_recorded_at timestamptz,
  buffer_rows bigint,
  metricool_rows bigint,
  total_rows bigint
)
language plpgsql security invoker set search_path='' as $$
begin
  if p_actor is null or not exists (
    select 1 from public.profiles p
    where p.id=p_actor and p.role='owner' and p.status='active'
  ) then raise exception 'owner_required'; end if;
  if p_limit is null or p_limit not between 1 and 20
  then raise exception 'invalid_limit'; end if;

  return query
  select o.source_run_id,
         min(o.observed_at),
         max(o.observed_at),
         max(o.recorded_at),
         count(*) filter (where o.provider='buffer'),
         count(*) filter (where o.provider='metricool'),
         count(*)
  from nara.connector_observations o
  where o.workspace_id='garciloga-marketing'
    and o.owner_id=p_actor
    and o.observed_at<=now()
    and o.observed_at>=now()-interval '14 days'
  group by o.source_run_id
  order by max(o.recorded_at) desc
  limit p_limit;
end $$;

revoke all on function public.nara_connector_owner_runs(uuid,integer)
 from public,anon,authenticated;
grant execute on function public.nara_connector_owner_runs(uuid,integer)
 to service_role;
