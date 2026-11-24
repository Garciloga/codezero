begin;
-- Admin-only setup choices, available before the first inventory location exists.
create function codezero_private.inventory_setup_read(p_org uuid,p_scope text,p_kind text,p_after uuid,p_limit integer)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare actor uuid:=auth.uid(); answer jsonb;
begin
 if actor is null or not codezero_private.inventory_setup_allowed(p_org,p_scope) then raise exception 'inventory setup denied' using errcode='42501';end if;
 if p_kind is null or p_kind not in ('branches','locations','members','categories') or p_limit is null or p_limit not between 1 and 100 then raise exception 'invalid setup query' using errcode='22023';end if;
 with choices as (
 select b.id,b.name as label,jsonb_build_object('code',b.code,'timezone',b.timezone) details from public.tt_branches b where p_kind='branches' and b.organization_id=p_org and b.active
 union all
 select l.id,l.name,jsonb_build_object('code',l.code,'kind',l.kind,'branch_id',l.branch_id,'parent_id',l.parent_id,'responsible_user_id',l.responsible_user_id,'deputy_user_id',l.deputy_user_id)
 from public.inventory_locations l where p_kind='locations' and l.organization_id=p_org and l.active
 union all
 select m.user_id,coalesce(nullif(m.display_name,''),'Colaborador'),jsonb_build_object('role',m.role,'has_seat',exists(select 1 from public.organization_module_seats s where s.organization_id=p_org and s.user_id=m.user_id and s.entitlement_key='inventory_'||p_scope))
 from public.organization_memberships m where p_kind='members' and m.organization_id=p_org and m.active
 union all
 select c.id,c.name,'{}'::jsonb from public.inventory_categories c where p_kind='categories' and c.organization_id=p_org and c.scope=p_scope and c.active
 )
 select coalesce(jsonb_agg(to_jsonb(q) order by q.id),'[]'::jsonb) into answer from (select * from choices where p_after is null or id>p_after order by id limit p_limit) q;
 return answer;
end $$;
create function public.inventory_setup_read(p_org uuid,p_scope text,p_kind text,p_after uuid default null,p_limit integer default 50)
returns jsonb language sql stable security invoker set search_path='' as $$
 select codezero_private.inventory_setup_read(p_org,p_scope,p_kind,p_after,p_limit);
$$;
revoke all on function codezero_private.inventory_setup_read(uuid,text,text,uuid,integer),public.inventory_setup_read(uuid,text,text,uuid,integer) from public,anon,authenticated,service_role;
grant execute on function codezero_private.inventory_setup_read(uuid,text,text,uuid,integer),public.inventory_setup_read(uuid,text,text,uuid,integer) to authenticated;
commit;