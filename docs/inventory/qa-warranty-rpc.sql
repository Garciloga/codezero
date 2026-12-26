begin;
create function codezero_private.inventory_warranty_set(p_org uuid,p_request uuid,p_asset uuid,p_acquired date,p_until date,p_supplier uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); st public.inventory_asset_custody%rowtype; old public.inventory_command_receipts%rowtype; payload jsonb; answer jsonb;
begin
 if actor is null or p_org is null or p_request is null or p_asset is null then raise exception 'inventory access denied' using errcode='42501';end if;
 perform 1 from public.inventory_assets where organization_id=p_org and id=p_asset for update;
 select * into st from public.inventory_asset_custody where organization_id=p_org and asset_id=p_asset for update;
 if not codezero_private.inventory_can(p_org,st.location_id,'assets','operate') then raise exception 'inventory access denied' using errcode='42501';end if;
 if (p_acquired is not null and not isfinite(p_acquired)) or (p_until is not null and not isfinite(p_until)) or (p_acquired is not null and p_until is not null and p_until<p_acquired) then raise exception 'invalid warranty dates' using errcode='23514';end if;
 if p_supplier is not null and not exists(select 1 from public.inventory_suppliers s where s.organization_id=p_org and s.id=p_supplier and s.active) then raise exception 'inventory access denied' using errcode='42501';end if;
 payload:=jsonb_build_object('asset_id',p_asset,'acquired_on',p_acquired,'warranty_until',p_until,'supplier_id',p_supplier);
 perform pg_advisory_xact_lock(hashtextextended(p_org::text||':'||actor::text||':'||p_request::text,0));
 select * into old from public.inventory_command_receipts where organization_id=p_org and actor_id=actor and request_id=p_request;
 if found then
 if old.command_kind<>'warranty_set' or old.payload<>payload then raise exception 'inventory request conflict' using errcode='22023';end if;return old.result;end if;
 if st.status='retired' then raise exception 'retired asset' using errcode='23514';end if;
 update public.inventory_assets set acquired_on=p_acquired,warranty_until=p_until,supplier_id=p_supplier where organization_id=p_org and id=p_asset;
 answer:=jsonb_build_object('ok',true,'asset_id',p_asset);
 insert into public.inventory_command_receipts(organization_id,actor_id,request_id,command_kind,payload,result) values(p_org,actor,p_request,'warranty_set',payload,answer);
 return answer;
end $$;
create function codezero_private.inventory_asset_admin_read(p_org uuid,p_location uuid,p_kind text,p_after uuid,p_limit integer)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare actor uuid:=auth.uid(); answer jsonb; today date;
begin
 if actor is null or not codezero_private.inventory_can(p_org,p_location,'assets','view') then raise exception 'inventory access denied' using errcode='42501';end if;
 if p_kind is null or p_kind not in ('warranties','retirements') or p_limit is null or p_limit not between 1 and 100 then raise exception 'invalid query' using errcode='22023';end if;
 if p_kind='warranties' then
 select (now() at time zone case when exists(select 1 from pg_catalog.pg_timezone_names tz where tz.name=b.timezone) then b.timezone else 'UTC' end)::date into today from public.inventory_locations l join public.tt_branches b on b.organization_id=l.organization_id and b.id=l.branch_id where l.organization_id=p_org and l.id=p_location;
 select coalesce(jsonb_agg(to_jsonb(q) order by q.id),'[]'::jsonb) into answer from (
 select a.id,a.tag,a.name,a.acquired_on,a.warranty_until,s.name as supplier_name,
 case when a.warranty_until is null then 'unknown' when a.warranty_until<today then 'expired' when a.warranty_until<=today+30 then 'expiring' else 'valid' end status,
 a.warranty_until-today days_remaining
 from public.inventory_assets a join public.inventory_asset_custody c on c.organization_id=a.organization_id and c.asset_id=a.id
 left join public.inventory_suppliers s on s.organization_id=a.organization_id and s.id=a.supplier_id
 where a.organization_id=p_org and c.location_id=p_location and c.status<>'retired' and (p_after is null or a.id>p_after)
 order by a.id limit p_limit) q;
 else
 select coalesce(jsonb_agg(to_jsonb(q) order by q.id),'[]'::jsonb) into answer from (
 select r.id,r.asset_id,a.tag,a.name,r.status,r.disposition,r.reason,r.requested_at,r.decided_at,r.decision_reason,
 (r.status='pending' and r.requested_by<>actor and codezero_private.inventory_can(p_org,p_location,'assets','approve')) can_decide,
 (r.status='pending' and r.requested_by=actor and codezero_private.inventory_can(p_org,p_location,'assets','operate')) can_cancel
 from public.inventory_retirement_requests r join public.inventory_assets a on a.organization_id=r.organization_id and a.id=r.asset_id
 join public.inventory_asset_custody c on c.organization_id=r.organization_id and c.asset_id=r.asset_id
 where r.organization_id=p_org and r.location_id=p_location and codezero_private.inventory_can(p_org,c.location_id,'assets','view') and (r.requested_by=actor or codezero_private.inventory_can(p_org,p_location,'assets','approve')) and (p_after is null or r.id>p_after)
 order by r.id limit p_limit) q;
 end if;
 return answer;
end $$;
create function public.inventory_warranty_set(p_org uuid,p_request uuid,p_asset uuid,p_acquired date,p_until date,p_supplier uuid default null)
returns jsonb language sql security invoker set search_path='' as $$ select codezero_private.inventory_warranty_set(p_org,p_request,p_asset,p_acquired,p_until,p_supplier); $$;
create function public.inventory_asset_admin_read(p_org uuid,p_location uuid,p_kind text,p_after uuid default null,p_limit integer default 50)
returns jsonb language sql stable security invoker set search_path='' as $$ select codezero_private.inventory_asset_admin_read(p_org,p_location,p_kind,p_after,p_limit); $$;
revoke all on function public.inventory_warranty_set(uuid,uuid,uuid,date,date,uuid),codezero_private.inventory_warranty_set(uuid,uuid,uuid,date,date,uuid),public.inventory_asset_admin_read(uuid,uuid,text,uuid,integer),codezero_private.inventory_asset_admin_read(uuid,uuid,text,uuid,integer) from public,anon,authenticated,service_role;
grant execute on function public.inventory_warranty_set(uuid,uuid,uuid,date,date,uuid),codezero_private.inventory_warranty_set(uuid,uuid,uuid,date,date,uuid),public.inventory_asset_admin_read(uuid,uuid,text,uuid,integer),codezero_private.inventory_asset_admin_read(uuid,uuid,text,uuid,integer) to authenticated;
commit;