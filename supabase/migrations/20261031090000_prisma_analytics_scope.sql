-- Prisma Evolution F3 · authorized analytics scope + export audit.
-- Versioned SQL. Review in isolated QA before deployment; DO NOT apply to production automatically.
-- Reuses codezero_private.organization_access (owner/admin: all; manager: transitive chain;
-- supervisor: direct reports; explicit team grants). No new permission model.
do $prisma_f3_reconcile$
begin
 if to_regprocedure('public.prisma_analytics_scope(uuid,uuid,text)') is not null
    or to_regprocedure('public.prisma_analytics_record_export(uuid,uuid,text,text)') is not null
 then raise exception 'PRISMA_ANALYTICS_SCHEMA_PREEXISTS_RECONCILE_FIRST' using errcode='55000';
 end if;
end
$prisma_f3_reconcile$;

-- Optimizes the per-organization monthly evidence scan used by the analytics readers.
create index if not exists learning_history_org_user_date_idx on public.learning_evidence_history(organization_id,user_id,observed_at);

-- p_level: 'team'         -> people in the actor's organization_access scope, excluding the actor.
--                             Requires owner/admin/manager/supervisor or an explicit team view grant.
--          'organization' -> every active member; owner/admin only.
-- Returns identity/structure only. Evidence is read separately with the user's session (RLS).
create or replace function public.prisma_analytics_scope(p_actor uuid, p_org uuid, p_level text)
returns jsonb language plpgsql stable security invoker set search_path='' as $$
declare actor_role text; members jsonb; teams jsonb;
begin
 select m.role into actor_role from public.profiles p
  join public.organization_memberships m on m.user_id=p.id and m.active
  join public.organizations o on o.id=m.organization_id and o.active
  where p.id=p_actor and p.status='active' and m.organization_id=p_org;
 if actor_role is null then raise exception 'FORBIDDEN' using errcode='42501'; end if;
 if p_level='organization' then
  if actor_role not in ('owner','admin') then raise exception 'FORBIDDEN' using errcode='42501'; end if;
 elsif p_level='team' then
  if actor_role not in ('owner','admin','manager','supervisor')
   and not exists(select 1 from public.organization_team_grants g where g.organization_id=p_org and g.user_id=p_actor and g.can_view)
  then raise exception 'FORBIDDEN' using errcode='42501'; end if;
 else raise exception 'INVALID_LEVEL'; end if;

 select coalesce(jsonb_agg(jsonb_build_object('userId',m.user_id,'displayName',m.display_name,'role',m.role,
   'positionKey',m.learning_position_key,
   'teamIds',coalesce((select jsonb_agg(tm.team_id order by tm.team_id) from public.organization_team_members tm where tm.organization_id=p_org and tm.user_id=m.user_id),'[]'::jsonb))
   order by m.display_name, m.user_id),'[]'::jsonb)
 into members
 from public.organization_memberships m
 where m.organization_id=p_org and m.active
  and (p_level='organization' or (m.user_id<>p_actor and exists(
   select 1 from codezero_private.organization_access a where a.organization_id=p_org and a.viewer_id=p_actor and a.target_id=m.user_id)));

 select coalesce(jsonb_agg(jsonb_build_object('id',t.id,'name',t.name) order by t.name),'[]'::jsonb) into teams
 from public.organization_teams t where t.organization_id=p_org
  and (p_level='organization' or exists(select 1 from public.organization_team_members tm
   join codezero_private.organization_access a on a.organization_id=tm.organization_id and a.target_id=tm.user_id and a.viewer_id=p_actor
   where tm.organization_id=p_org and tm.team_id=t.id and tm.user_id<>p_actor));
 return jsonb_build_object('role',actor_role,'level',p_level,'members',members,'teams',teams);
end $$;
revoke all on function public.prisma_analytics_scope(uuid,uuid,text) from public, anon, authenticated;
grant execute on function public.prisma_analytics_scope(uuid,uuid,text) to service_role;

-- Every monthly report export is audited (aggregates only; owner/admin only).
create or replace function public.prisma_analytics_record_export(p_actor uuid, p_org uuid, p_month text, p_format text)
returns uuid language plpgsql security invoker set search_path='' as $$
declare audit_id uuid;
begin
 if not exists(select 1 from public.profiles p join public.organization_memberships m on m.user_id=p.id and m.active
   join public.organizations o on o.id=m.organization_id and o.active
   where p.id=p_actor and p.status='active' and m.organization_id=p_org and m.role in ('owner','admin'))
 then raise exception 'FORBIDDEN' using errcode='42501'; end if;
 if p_month !~ '^\d{4}-(0[1-9]|1[0-2])$' or p_format not in ('csv') then raise exception 'INVALID_EXPORT'; end if;
 insert into public.organization_audit_log(organization_id,actor_id,action,metadata)
 values(p_org,p_actor,'prisma_analytics_export',jsonb_build_object('month',p_month,'format',p_format,'contract',1))
 returning id into audit_id;
 return audit_id;
end $$;
revoke all on function public.prisma_analytics_record_export(uuid,uuid,text,text) from public, anon, authenticated;
grant execute on function public.prisma_analytics_record_export(uuid,uuid,text,text) to service_role;
