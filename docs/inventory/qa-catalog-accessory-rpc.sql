begin;
create table public.inventory_accessory_events (
 organization_id uuid not null,id uuid not null default gen_random_uuid(),
 parent_id uuid not null,child_id uuid not null,kind text not null check(kind in ('attach','detach')),
 actor_id uuid not null,reason text not null check(length(btrim(reason)) between 1 and 500),
 recorded_at timestamptz not null default clock_timestamp(),primary key(organization_id,id),
 foreign key(organization_id,parent_id) references public.inventory_assets(organization_id,id),
 foreign key(organization_id,child_id) references public.inventory_assets(organization_id,id),
 foreign key(organization_id,actor_id) references public.organization_memberships(organization_id,user_id),
 check(parent_id<>child_id)
);
create table public.inventory_accessory_links (
 organization_id uuid not null,parent_id uuid not null,child_id uuid not null,
 primary key(organization_id,child_id),
 foreign key(organization_id,parent_id) references public.inventory_assets(organization_id,id),
 foreign key(organization_id,child_id) references public.inventory_assets(organization_id,id),check(parent_id<>child_id)
);
create index inventory_accessory_parent on public.inventory_accessory_links(organization_id,parent_id);
alter table public.inventory_accessory_events enable row level security;
alter table public.inventory_accessory_links enable row level security;
revoke all on public.inventory_accessory_events,public.inventory_accessory_links from public,anon,authenticated,service_role;
create trigger inventory_accessory_events_immutable before update or delete on public.inventory_accessory_events for each row execute function codezero_private.inventory_reject_history_change();
create trigger inventory_accessory_events_no_truncate before truncate on public.inventory_accessory_events for each statement execute function codezero_private.inventory_reject_history_change();

create function codezero_private.inventory_catalog_command(p_org uuid,p_request uuid,p_kind text,p_fields jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); allowed text[]; scope_key text; loc uuid; category uuid; supplier uuid; parent_asset uuid; child_asset uuid; parent_state public.inventory_asset_custody%rowtype; child_state public.inventory_asset_custody%rowtype; item_id uuid; result_json jsonb; previous public.inventory_command_receipts%rowtype; nm text; why text; scale_val integer; days_val integer; admin_ok boolean;
begin
 if actor is null or p_org is null or p_request is null or p_fields is null or jsonb_typeof(p_fields)<>'object' then raise exception 'inventory access denied' using errcode='42501';end if;
 case p_kind
 when 'asset' then allowed:=array['tag','name','category_id','manufacturer','model','serial','location_id'];
 when 'product' then allowed:=array['sku','name','category_id','barcode','unit','unit_scale','tracks_lots'];
 when 'supplier' then allowed:=array['name','tax_reference','payment_terms','lead_days'];
 when 'contact' then allowed:=array['supplier_id','name','email','phone','position','is_primary'];
 when 'attach','detach' then allowed:=array['parent_id','child_id','reason'];
 else raise exception 'unsupported catalog command' using errcode='22023';end case;
 if exists(select 1 from jsonb_object_keys(p_fields) k where not(k=any(allowed))) then raise exception 'unexpected inventory field' using errcode='22023';end if;
 if p_kind in ('asset','product','supplier','contact') then
 nm:=btrim(p_fields->>'name');
 if nm is null or length(nm) not between 1 and 160 then raise exception 'invalid name' using errcode='22023';end if;
 end if;
 if p_kind in ('asset','product') then
 category:=(p_fields->>'category_id')::uuid;
 select c.scope into scope_key from public.inventory_categories c where c.organization_id=p_org and c.id=category and c.active;
 if scope_key is null then raise exception 'inventory access denied' using errcode='42501';end if;
 end if;
 if p_kind='asset' then
 loc:=(p_fields->>'location_id')::uuid;
 if scope_key<>'assets' or not codezero_private.inventory_can(p_org,loc,'assets','operate') then raise exception 'inventory access denied' using errcode='42501';end if;
 elsif p_kind in ('attach','detach') then
 parent_asset:=(p_fields->>'parent_id')::uuid;child_asset:=(p_fields->>'child_id')::uuid;why:=btrim(p_fields->>'reason');
 if parent_asset is null or child_asset is null or parent_asset=child_asset or why is null or length(why) not between 1 and 500 then raise exception 'invalid accessory' using errcode='22023';end if;
 -- Serialize relationship changes for a tenant to prevent concurrent cycles.
 perform pg_advisory_xact_lock(hashtextextended('inventory-accessories:'||p_org::text,0));
 perform 1 from public.inventory_assets where organization_id=p_org and id in (parent_asset,child_asset) order by id for update;
 select * into parent_state from public.inventory_asset_custody where organization_id=p_org and asset_id=parent_asset for update;
 select * into child_state from public.inventory_asset_custody where organization_id=p_org and asset_id=child_asset for update;
 if not codezero_private.inventory_can(p_org,parent_state.location_id,'assets','operate') or not codezero_private.inventory_can(p_org,child_state.location_id,'assets','operate') then raise exception 'inventory access denied' using errcode='42501';end if;
 else
 -- Organization-wide catalogs are restricted to administrators with an active licensed scope.
 select exists(select 1 from public.organization_memberships m where m.organization_id=p_org and m.user_id=actor and m.active and m.role in ('owner','admin')) into admin_ok;
 if not admin_ok or not exists(select 1 from public.inventory_locations l where l.organization_id=p_org and ((p_kind='product' and codezero_private.inventory_can(p_org,l.id,scope_key,'operate')) or (p_kind in ('supplier','contact') and (codezero_private.inventory_can(p_org,l.id,'assets','operate') or codezero_private.inventory_can(p_org,l.id,'operations','operate'))))) then raise exception 'inventory access denied' using errcode='42501';end if;
 end if;
 perform pg_advisory_xact_lock(hashtextextended(p_org::text||':'||actor::text||':'||p_request::text,0));
 select * into previous from public.inventory_command_receipts where organization_id=p_org and actor_id=actor and request_id=p_request;
 if found then
 if previous.command_kind<>p_kind or previous.payload<>p_fields then raise exception 'inventory request conflict' using errcode='22023';end if;
 return previous.result;end if;
 item_id:=gen_random_uuid();
 case p_kind
 when 'asset' then
 if coalesce(length(btrim(p_fields->>'tag')),0) not between 1 and 100 or (nullif(btrim(p_fields->>'serial'),'') is not null and nullif(btrim(p_fields->>'manufacturer'),'') is null) then raise exception 'invalid asset identity' using errcode='22023';end if;
 insert into public.inventory_assets(organization_id,id,tag,name,category_id,manufacturer,model,serial)
 values(p_org,item_id,btrim(p_fields->>'tag'),nm,category,nullif(btrim(p_fields->>'manufacturer'),''),nullif(btrim(p_fields->>'model'),''),nullif(btrim(p_fields->>'serial'),''));
 insert into public.inventory_asset_events(organization_id,asset_id,kind,expected_version,actor_id,location_id,reason) values(p_org,item_id,'register',0,actor,loc,'Registro inicial');
 when 'product' then
 if coalesce(length(btrim(p_fields->>'sku')),0) not between 1 and 100 or coalesce(length(btrim(p_fields->>'unit')),0) not between 1 and 32 or jsonb_typeof(p_fields->'unit_scale') is distinct from 'number' or coalesce(p_fields->>'unit_scale','') !~ '^[0-6]$' or jsonb_typeof(p_fields->'tracks_lots') is distinct from 'boolean' then raise exception 'invalid product' using errcode='22023';end if;
 scale_val:=(p_fields->>'unit_scale')::integer;
 insert into public.inventory_products(organization_id,id,scope,sku,name,category_id,barcode,unit,unit_scale,tracks_lots)
 values(p_org,item_id,scope_key,btrim(p_fields->>'sku'),nm,category,nullif(btrim(p_fields->>'barcode'),''),btrim(p_fields->>'unit'),scale_val,(p_fields->>'tracks_lots')::boolean);
 when 'supplier' then
 if p_fields->>'lead_days' is not null then
 if jsonb_typeof(p_fields->'lead_days')<>'number' or p_fields->>'lead_days' !~ '^[0-9]+$' then raise exception 'invalid lead days' using errcode='22023';end if;
 days_val:=(p_fields->>'lead_days')::integer;end if;
 insert into public.inventory_suppliers(organization_id,id,name,tax_reference,payment_terms,lead_days)
 values(p_org,item_id,nm,nullif(btrim(p_fields->>'tax_reference'),''),nullif(btrim(p_fields->>'payment_terms'),''),days_val);
 when 'contact' then
 supplier:=(p_fields->>'supplier_id')::uuid;
 if not exists(select 1 from public.inventory_suppliers s where s.organization_id=p_org and s.id=supplier and s.active) then raise exception 'inventory access denied' using errcode='42501';end if;
 if jsonb_typeof(p_fields->'is_primary') is distinct from 'boolean' or (p_fields->>'email' is not null and p_fields->>'email' !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$') then raise exception 'invalid contact' using errcode='22023';end if;
 insert into public.inventory_supplier_contacts(organization_id,id,supplier_id,name,email,phone,position,is_primary)
 values(p_org,item_id,supplier,nm,nullif(btrim(p_fields->>'email'),''),nullif(btrim(p_fields->>'phone'),''),nullif(btrim(p_fields->>'position'),''),(p_fields->>'is_primary')::boolean);
 when 'attach' then
 if parent_state.status='retired' or child_state.status='retired' or parent_state.location_id<>child_state.location_id or parent_state.custodian_id is distinct from child_state.custodian_id then raise exception 'accessory custody mismatch' using errcode='23514';end if;
 if exists(with recursive ancestry(id) as (select parent_asset union select l.parent_id from public.inventory_accessory_links l join ancestry a on l.child_id=a.id where l.organization_id=p_org) select 1 from ancestry where id=child_asset) then raise exception 'cyclic accessory link' using errcode='23514';end if;
 insert into public.inventory_accessory_links values(p_org,parent_asset,child_asset);
 insert into public.inventory_accessory_events(organization_id,id,parent_id,child_id,kind,actor_id,reason) values(p_org,item_id,parent_asset,child_asset,p_kind,actor,why);
 when 'detach' then
 delete from public.inventory_accessory_links where organization_id=p_org and parent_id=parent_asset and child_id=child_asset;
 if not found then raise exception 'accessory link not found' using errcode='23514';end if;
 insert into public.inventory_accessory_events(organization_id,id,parent_id,child_id,kind,actor_id,reason) values(p_org,item_id,parent_asset,child_asset,p_kind,actor,why);
 end case;
 result_json:=jsonb_build_object('ok',true,'event_id',item_id);
 insert into public.inventory_command_receipts(organization_id,actor_id,request_id,command_kind,payload,result) values(p_org,actor,p_request,p_kind,p_fields,result_json);
 return result_json;
end $$;
revoke all on function codezero_private.inventory_catalog_command(uuid,uuid,text,jsonb) from public,anon,authenticated,service_role;
grant execute on function codezero_private.inventory_catalog_command(uuid,uuid,text,jsonb) to authenticated;
create or replace function public.inventory_submit(p_org uuid,p_request uuid,p_kind text,p_fields jsonb)
returns jsonb language sql security invoker set search_path='' as $$
 select case when p_kind in ('asset','product','supplier','contact','attach','detach') then codezero_private.inventory_catalog_command(p_org,p_request,p_kind,p_fields) else codezero_private.inventory_execute_command(p_org,p_request,p_kind,p_fields) end;
$$;
commit;