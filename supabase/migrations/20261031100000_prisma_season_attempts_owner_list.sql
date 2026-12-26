-- Prisma Evolution F4 · owner-only listing of season attempts for the personal analytics bridge.
-- Read-only, service_role only; the actor id always comes from the authenticated server session.
-- Rollback: supabase/rollbacks/20261031100000_prisma_season_attempts_owner_list.down.sql
create or replace function public.prisma_season_attempts_for_owner(p_actor uuid,p_limit integer default 10)
returns jsonb language sql stable security invoker set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object(
  'attemptId',a.id,'ownerId',a.owner_id,'role',a.role,'experience',a.experience,
  'comparisonAuthorized',a.comparison_authorized,'revision',a.revision,'runs',a.runs,'updatedAt',a.updated_at)
  order by a.updated_at desc),'[]'::jsonb)
 from (select * from codezero_private.prisma_season_attempts
       where owner_id=p_actor order by updated_at desc limit least(greatest(coalesce(p_limit,10),1),20)) a;
$$;
revoke all on function public.prisma_season_attempts_for_owner(uuid,integer) from public,anon,authenticated;
grant execute on function public.prisma_season_attempts_for_owner(uuid,integer) to service_role;
