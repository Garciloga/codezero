-- C5 · Single source of the people whose history a viewer may aggregate. DRAFT for
-- local QA only. Mirrors training_history_read exactly (codezero_private.organization_access
-- viewer → target in the organization) and adds the live-context guards used elsewhere:
-- active profile, active membership of viewer AND target, active organization.
-- Returns ids only; callers aggregate and must never expose per-person rows.
create function public.training_coverage_targets(p_org uuid)
returns setof uuid language sql stable security definer set search_path='' as $$
 select a.target_id
 from codezero_private.organization_access a
 join public.organizations o on o.id=a.organization_id and o.active
 join public.organization_memberships v on v.organization_id=a.organization_id and v.user_id=a.viewer_id and v.active
 join public.organization_memberships t on t.organization_id=a.organization_id and t.user_id=a.target_id and t.active
 join public.profiles p on p.id=a.viewer_id and p.status='active'
 where a.organization_id=p_org and a.viewer_id=(select auth.uid())
 order by a.target_id;
$$;
revoke all on function public.training_coverage_targets(uuid) from public, anon;
grant execute on function public.training_coverage_targets(uuid) to authenticated;
