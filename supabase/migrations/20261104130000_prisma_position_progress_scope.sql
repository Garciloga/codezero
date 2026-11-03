-- Prisma Evolution 2.0 · Phase 5 · authorized position-tree progress scope.
-- Additive only: no existing table, row or function is changed.
-- Review in isolated QA before deployment; DO NOT apply to production automatically.
-- Rollback: supabase/rollbacks/20261104130000_prisma_position_progress_scope.down.sql (QA only).
--
-- Authorization reuses public.prisma_analytics_scope (organization_access chain,
-- owner/admin for 'organization'). Rows are limited to:
--   * members returned by that scope (organization boundary),
--   * position attempts (id 'pt-%') owned by those members,
--   * attempts the member explicitly shared with THIS organization (not revoked).
-- Free-text reasons are stripped here, so they never leave the database.
do $prisma_position_scope_reconcile$
begin
 if to_regprocedure('public.prisma_position_progress_scope(uuid,uuid,text)') is not null
 then raise exception 'PRISMA_POSITION_SCOPE_PREEXISTS_RECONCILE_FIRST' using errcode='55000';
 end if;
end
$prisma_position_scope_reconcile$;

create or replace function public.prisma_position_progress_scope(p_actor uuid, p_org uuid, p_level text)
returns jsonb language plpgsql stable security invoker set search_path='' as $$
declare scope jsonb; rows jsonb;
begin
 -- Raises 42501 for unauthorized viewers or levels.
 scope := public.prisma_analytics_scope(p_actor, p_org, p_level);
 select coalesce(jsonb_agg(jsonb_build_object(
   'userId', a.owner_id,
   'displayName', m->>'displayName',
   'teamIds', m->'teamIds',
   'updatedAt', to_char(a.updated_at at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS"Z"'),
   'attempt', jsonb_build_object('attemptId', a.id, 'role', a.role, 'experience', a.experience,
     'comparisonAuthorized', false,
     'runs', (select coalesce(jsonb_agg(run - 'commands' || jsonb_build_object('commands',
        (select coalesce(jsonb_agg(c - 'reason' order by ord),'[]'::jsonb) from jsonb_array_elements(run->'commands') with ordinality x(c,ord)))
        order by rord),'[]'::jsonb) from jsonb_array_elements(a.runs) with ordinality r(run,rord))))
   order by m->>'displayName', a.owner_id, a.id), '[]'::jsonb)
 into rows
 from jsonb_array_elements(scope->'members') m
 join codezero_private.prisma_season_attempts a on a.owner_id = (m->>'userId')::uuid and a.id like 'pt-%'
 join codezero_private.prisma_season_team_shares s on s.organization_id = p_org and s.owner_id = a.owner_id
   and s.attempt_id = a.id and s.revoked_at is null;
 return jsonb_build_object('level', p_level, 'teams', scope->'teams', 'rows', rows);
end $$;
revoke all on function public.prisma_position_progress_scope(uuid,uuid,text) from public, anon, authenticated;
grant execute on function public.prisma_position_progress_scope(uuid,uuid,text) to service_role;
