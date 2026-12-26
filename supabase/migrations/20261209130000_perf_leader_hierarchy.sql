-- Desempeño · «líder» = jerarquía real de reporte, no solo owner/admin.
-- perf_is_leader (PR #533) exigía organization_access.can_manage, que solo tienen owner/admin:
-- ningún manager ni supervisor podía ver las brechas de su equipo, aprobar sus objetivos,
-- asignar formación ni usar la vista de líder. Ahora:
--   · owner/admin: toda la organización (can_manage);
--   · manager: toda su línea descendente (reports_to, cualquier profundidad);
--   · supervisor: solo reportes directos.
-- Siempre debe existir la fila de acceso de la empresa (respeta la restricción por equipos de
-- rebuild_organization_access) y la persona objetivo debe estar activa. Los permisos de solo lectura
-- por equipo (organization_team_grants) NO convierten a nadie en líder.
begin;
create or replace function codezero_private.perf_is_leader(p_org uuid, p_target uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select codezero_private.perf_active_member(p_org)
    and (select auth.uid()) is not null and (select auth.uid()) <> p_target
    and exists (
      select 1 from codezero_private.organization_access a
      join public.organization_memberships target
        on target.organization_id = a.organization_id and target.user_id = a.target_id and target.active
      where a.organization_id = p_org and a.viewer_id = (select auth.uid()) and a.target_id = p_target
        and (a.can_manage or exists (
          with recursive chain as (
            select m.reports_to as boss, 1 as depth
              from public.organization_memberships m
             where m.organization_id = p_org and m.user_id = p_target and m.active
            union all
            select m.reports_to, c.depth + 1
              from chain c join public.organization_memberships m
                on m.organization_id = p_org and m.user_id = c.boss and m.active
             where c.depth < 30)
          select 1 from chain c join public.organization_memberships v
            on v.organization_id = p_org and v.user_id = c.boss and v.active
           where c.boss = (select auth.uid())
             and ((v.role = 'manager') or (v.role = 'supervisor' and c.depth = 1)))))
$$;
revoke all on function codezero_private.perf_is_leader(uuid,uuid) from public, anon;
grant execute on function codezero_private.perf_is_leader(uuid,uuid) to authenticated;
commit;
