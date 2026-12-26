begin;
create function codezero_private.inventory_workspace(p_org uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare actor uuid:=auth.uid(); result jsonb;
begin
 if actor is null or p_org is null or not exists(select 1 from public.organizations o join public.organization_memberships m on m.organization_id=o.id and m.user_id=actor and m.active where o.id=p_org and o.active) then raise exception 'inventory access denied' using errcode='42501';end if;
 select jsonb_build_object('organization_id',p_org,'scopes',coalesce(jsonb_agg(to_jsonb(s) order by s.scope),'[]'::jsonb)) into result from (
 select k.scope,codezero_private.inventory_setup_allowed(p_org,k.scope) can_setup,
 coalesce((select jsonb_agg(jsonb_build_object('id',l.id,'name',l.name,'branch_id',l.branch_id,
 'can_operate',codezero_private.inventory_can(p_org,l.id,k.scope,'operate'),
 'can_approve',codezero_private.inventory_can(p_org,l.id,k.scope,'approve'),
 'can_view_cost',codezero_private.inventory_can(p_org,l.id,k.scope,'view_cost')) order by l.name,l.id)
 from public.inventory_locations l where l.organization_id=p_org and codezero_private.inventory_can(p_org,l.id,k.scope,'view')),'[]'::jsonb) locations
 from (values ('assets'),('operations')) k(scope)
 ) s where s.can_setup or jsonb_array_length(s.locations)>0;
 return result;
end $$;
create function public.inventory_workspace(p_org uuid) returns jsonb language sql stable security invoker set search_path='' as $$ select codezero_private.inventory_workspace(p_org); $$;
revoke all on function public.inventory_workspace(uuid),codezero_private.inventory_workspace(uuid) from public,anon,authenticated,service_role;
grant execute on function public.inventory_workspace(uuid),codezero_private.inventory_workspace(uuid) to authenticated;
commit;