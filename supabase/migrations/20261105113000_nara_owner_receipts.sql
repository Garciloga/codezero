-- Owner-only read of actual, immutable publication receipts.
-- Scheduled posts and uncertain dispatches are intentionally excluded.
create or replace function public.nara_queue_owner_receipts(
  p_actor uuid, p_limit integer default 50
)
returns table (
  job_id uuid,
  channel text,
  account_identity text,
  provider text,
  provider_post_id text,
  network_url text,
  provider_confirmed_at timestamptz,
  retrieved_at timestamptz
)
language plpgsql security invoker set search_path = '' as $$
begin
  if not exists (
    select 1 from public.profiles p
    where p.id = p_actor and p.role = 'owner' and p.status = 'active'
  ) then raise exception 'owner_required'; end if;
  if p_limit is null or p_limit < 1 or p_limit > 100 then
    raise exception 'invalid_limit'; end if;
  return query
    select j.id, j.channel, j.account_identity,
      r.provider, r.provider_post_id, r.network_url,
      r.provider_confirmed_at, r.retrieved_at
    from nara.publication_receipts r
    join nara.publication_jobs j on j.id = r.job_id
    where j.workspace_id = 'garciloga-marketing'
      and j.status = 'published' and j.proof_id = r.id
    order by r.provider_confirmed_at desc, r.id desc
    limit p_limit;
end $$;

revoke all on function public.nara_queue_owner_receipts(uuid,integer)
  from public, anon, authenticated;
grant execute on function public.nara_queue_owner_receipts(uuid,integer)
  to service_role;
