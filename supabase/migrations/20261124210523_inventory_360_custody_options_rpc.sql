begin;
create function codezero_private.inventory_custody_options(p_org uuid,p_location uuid,p_kind text,p_asset uuid,p_after uuid,p_limit integer,p_search text)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare actor uuid:=auth.uid(); result jsonb; term text:=btrim(coalesce(p_search,''));
begin
 if actor is null or not codezero_private.inventory_can(p_org,p_location,'assets','operate') then raise exception 'inventory access denied' using errcode='42501';end if;
 if p_kind is null or p_kind not in ('members','asset') or p_limit is null or p_limit not between 1 and 100 or length(term)>100 then raise exception 'invalid custody query' using errcode='22023';end if;
 if p_kind='members' then
 select coalesce(jsonb_agg(to_jsonb(q) order by q.id),'[]'::jsonb) into result from (
 select m.user_id id,coalesce(nullif(m.display_name,''),'Colaborador') label
 from public.organization_memberships m where m.organization_id=p_org and m.active
 and (p_after is null or m.user_id>p_after) and (term='' or strpos(lower(coalesce(m.display_name,'')),lower(term))>0)
 order by m.user_id limit p_limit) q;
 else
 select jsonb_build_object('id',a.id,'name',a.name,'tag',a.tag,'status',c.status,'condition',c.condition,'version',c.version,'custodian_id',c.custodian_id,'custodian_name',m.display_name,
 'can_assign',c.status='stored' and c.condition in ('new','good','fair') and not exists(select 1 from public.inventory_maintenance_jobs j where j.organization_id=p_org and j.asset_id=a.id and j.status='in_progress'),
 'can_return',c.status in ('assigned','loaned'))
 into result from public.inventory_assets a join public.inventory_asset_custody c on c.organization_id=a.organization_id and c.asset_id=a.id
 left join public.organization_memberships m on m.organization_id=c.organization_id and m.user_id=c.custodian_id
 where a.organization_id=p_org and a.id=p_asset and c.location_id=p_location;
 if result is null then raise exception 'inventory access denied' using errcode='42501';end if;
 end if;return result;
end $$;
create function public.inventory_custody_options(p_org uuid,p_location uuid,p_kind text,p_asset uuid default null,p_after uuid default null,p_limit integer default 50,p_search text default '')
returns jsonb language sql stable security invoker set search_path='' as $$ select codezero_private.inventory_custody_options(p_org,p_location,p_kind,p_asset,p_after,p_limit,p_search); $$;
revoke all on function public.inventory_custody_options(uuid,uuid,text,uuid,uuid,integer,text),codezero_private.inventory_custody_options(uuid,uuid,text,uuid,uuid,integer,text) from public,anon,authenticated,service_role;
grant execute on function public.inventory_custody_options(uuid,uuid,text,uuid,uuid,integer,text),codezero_private.inventory_custody_options(uuid,uuid,text,uuid,uuid,integer,text) to authenticated;
commit;