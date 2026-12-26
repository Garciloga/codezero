-- Restrict peer directory to licensed company seats. Do not disclose peers to unlicensed employees.
create or replace function public.perf_peer_candidates(p_cycle uuid)
returns table(user_id uuid, display_name text)
language sql stable security definer set search_path = '' as $$
  select distinct other.user_id, other.display_name
  from public.perf_review_cycles c
  join public.organization_memberships actor
    on actor.organization_id = c.organization_id
   and actor.user_id = (select auth.uid())
   and actor.active
  join public.organization_team_members own_team
    on own_team.organization_id = c.organization_id
   and own_team.user_id = actor.user_id
  join public.organization_team_members team_member
    on team_member.organization_id = c.organization_id
   and team_member.team_id = own_team.team_id
   and team_member.user_id <> actor.user_id
  join public.organization_memberships other
    on other.organization_id = c.organization_id
   and other.user_id = team_member.user_id
   and other.active
  where codezero_private.perf_active_member(c.organization_id)
    and codezero_private.org_module_access(c.organization_id,other.user_id,'performance_reviews')
    and c.id = p_cycle and c.state = 'open' and c.includes_peers;
$$;
revoke all on function public.perf_peer_candidates(uuid) from public,anon;
grant execute on function public.perf_peer_candidates(uuid) to authenticated;
