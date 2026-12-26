begin;

do $$
declare
 o uuid := gen_random_uuid(); a uuid := gen_random_uuid(); b uuid := gen_random_uuid();
 u uuid := gen_random_uuid(); employee uuid := gen_random_uuid(); outsider uuid := gen_random_uuid();
 br uuid := gen_random_uuid(); loc uuid := gen_random_uuid(); cat uuid := gen_random_uuid();
 prod_cat uuid := gen_random_uuid(); prod uuid := gen_random_uuid(); supplier uuid := gen_random_uuid();
 lot_product uuid := gen_random_uuid(); lot_id uuid;
 job_id uuid; order_id uuid; request_id uuid := gen_random_uuid(); fields jsonb; result jsonb; history jsonb;
begin
 insert into auth.users(id,email) values (u,u||'@example.invalid'),(employee,employee||'@example.invalid'),
   (outsider,outsider||'@example.invalid');
 insert into public.organizations(id,name,active) values (o,'Inventory local test',true);
 insert into public.organization_memberships(organization_id,user_id,role,display_name)
   values (o,u,'owner','Inventory owner'),(o,employee,'learner','Inventory employee');
 insert into public.tt_branches(organization_id,id,code,name,timezone,currency) values (o,br,'QA','Branch','UTC','MXN');
 insert into public.inventory_locations(organization_id,id,branch_id,code,name,kind)
   values (o,loc,br,'STORE','Warehouse','warehouse');
 insert into public.inventory_categories(organization_id,id,scope,name)
   values (o,cat,'assets','Equipment'),(o,prod_cat,'operations','Stock');
 insert into public.inventory_assets(organization_id,id,tag,name,category_id)
   values (o,a,'COMPUTER','Computer',cat),(o,b,'CHARGER','Charger',cat);
 insert into public.inventory_asset_events(organization_id,asset_id,kind,expected_version,actor_id,location_id,reason)
   values (o,a,'register',0,u,loc,'Local test'),(o,b,'register',0,u,loc,'Local test');
 insert into public.inventory_products(organization_id,id,scope,sku,name,category_id,unit)
   values (o,prod,'operations','SKU','Paper',prod_cat,'unit');
 insert into public.inventory_suppliers(organization_id,id,name) values (o,supplier,'Supplier');
 insert into public.organization_module_entitlements(organization_id,entitlement_key,seat_limit,valid_until,sources)
   values (o,'inventory_assets',2,now()+interval '1 day',array['qa']),
          (o,'inventory_operations',1,now()+interval '1 day',array['qa']);
 insert into public.organization_module_seats(organization_id,entitlement_key,user_id,assigned_by)
   values (o,'inventory_assets',u,u),(o,'inventory_operations',u,u);

 perform set_config('request.jwt.claim.sub',u::text,true);
 execute 'set local role authenticated';
 if public.inventory_module_access(o,'assets') is distinct from true then raise exception 'owner access'; end if;
 perform public.inventory_submit(o,gen_random_uuid(),'attach',jsonb_build_object('parent_id',a,'child_id',b,'reason','Local test'));
 fields := jsonb_build_object('asset_id',a,'location_id',loc,'custodian_id',employee,'expected_version',1,'reason','Local test');
 -- A separately assigned child cannot be included in an assignment. The
 -- group call must leave the parent in its original state regardless of ID order.
 perform public.inventory_submit(o,gen_random_uuid(),'assign',fields||jsonb_build_object('asset_id',b));
 begin
   perform public.inventory_group_custody(o,request_id,'assign',fields||jsonb_build_object('reviewed_members',public.inventory_group_snapshot(o,loc,a)));
   raise exception 'group failure expected';
 exception when check_violation then null;
 end;
 result := public.inventory_custody_options(o,loc,'asset',a);
 if result->>'status'<>'stored' or (result->>'version')::int<>1 then raise exception 'group partially committed'; end if;
 perform public.inventory_submit(o,gen_random_uuid(),'return',fields||jsonb_build_object('asset_id',b,'expected_version',2,'condition','good'));
 fields := fields||jsonb_build_object('reviewed_members',public.inventory_group_snapshot(o,loc,a));
 result := public.inventory_group_custody(o,request_id,'assign',fields);
 if result->>'assets_changed'<>'2'
     or result<>public.inventory_group_custody(o,request_id,'assign',fields) then raise exception 'group assign/retry'; end if;
 if public.inventory_custody_options(o,loc,'asset',b)->>'status'<>'assigned' then raise exception 'child not assigned'; end if;
 result := public.inventory_group_custody(o,gen_random_uuid(),'return',fields||jsonb_build_object('expected_version',2,'condition','fair','reviewed_members',public.inventory_group_snapshot(o,loc,a)));
 if result->>'assets_changed'<>'2' or public.inventory_custody_options(o,loc,'asset',b)->>'status'<>'stored' then raise exception 'group return'; end if;

 perform public.inventory_warranty_set(o,gen_random_uuid(),a,current_date - 1,current_date + 10);
 perform public.inventory_settings_update(o,gen_random_uuid(),'assets','parameters',jsonb_build_object('warranty_alert_days',5,'maintenance_lead_days',1));
 if exists (select 1 from jsonb_array_elements(public.inventory_asset_admin_read(o,loc,'warranties')) e
     where e->>'id'=a::text and e->>'status'<>'valid') then raise exception 'warranty threshold'; end if;
 perform public.inventory_settings_update(o,gen_random_uuid(),'assets','parameters',jsonb_build_object('warranty_alert_days',20));
 if not exists (select 1 from jsonb_array_elements(public.inventory_asset_admin_read(o,loc,'warranties')) e
       where e->>'id'=a::text and e->>'status'='expiring')
    or jsonb_array_length(public.inventory_replenishment(o,loc,'assets')->'warranties_expiring')<>1 then
   raise exception 'configured warranty alerts missing';
 end if;

 job_id := (public.inventory_submit(o,gen_random_uuid(),'maintenance_schedule',jsonb_build_object(
   'asset_id',a,'kind','preventive','responsible_id',u,'scheduled_at',now()+interval '3 days','description','Local test'))->>'reference_id')::uuid;
 if job_id is null or not exists (select 1 from jsonb_array_elements(public.inventory_lifecycle_read(o,loc,'assets','maintenance')) e
     where e->>'id'=job_id::text and e->>'maintenance_alert' is null) then
   raise exception 'maintenance alert outside window';
 end if;
 perform public.inventory_settings_update(o,gen_random_uuid(),'assets','parameters',jsonb_build_object('maintenance_lead_days',5));
 if not exists (select 1 from jsonb_array_elements(public.inventory_lifecycle_read(o,loc,'assets','maintenance')) e
     where e->>'id'=job_id::text and e->>'maintenance_alert'='upcoming') then
   raise exception 'maintenance alert inside configured window';
 end if;

 order_id := (public.inventory_purchase_create(o,gen_random_uuid(),jsonb_build_object(
   'supplier_id',supplier,'location_id',loc,'currency','MXN','lines',jsonb_build_array(jsonb_build_object('product_id',prod,'quantity',2))))->>'order_id')::uuid;
 perform public.inventory_submit(o,gen_random_uuid(),'purchase_cancel',jsonb_build_object('order_id',order_id));
 if public.inventory_lookup(o,loc,'operations','order')<>'[]'::jsonb
     or public.inventory_lookup(o,loc,'operations','order_history')->0->>'id'<>order_id::text
     or public.inventory_purchase_read(o,order_id)->>'status'<>'cancelled' then raise exception 'closed order browse'; end if;
 fields := jsonb_build_object('product_id',prod,'location_id',loc,'quantity',2,'reason','Local test');
 perform public.inventory_submit(o,gen_random_uuid(),'stock',fields||jsonb_build_object('kind','receive'));
 perform public.inventory_submit(o,gen_random_uuid(),'stock',fields||jsonb_build_object('kind','consume','quantity',1));
 history := public.inventory_movement_history(o,loc,'operations',prod,null,1);
 if history->0->>'kind'<>'consume' or public.inventory_movement_history(o,loc,'operations',prod,(history->0->>'id')::uuid,1)->0->>'kind'<>'receive' then
   raise exception 'stock history pagination';
 end if;
 perform set_config('request.jwt.claim.sub',employee::text,true);
 if public.inventory_module_access(o,'assets') is distinct from false then raise exception 'access without seat'; end if;
 perform set_config('request.jwt.claim.sub',outsider::text,true);
 if public.inventory_module_access(o,'operations') is distinct from false then raise exception 'outsider access'; end if;
 begin
   perform public.inventory_evidence_access(o,a,'list');
   raise exception 'outsider read evidence';
 exception when insufficient_privilege then null;
 end;
 begin
   perform public.inventory_movement_history(o,loc,'operations',prod);
   raise exception 'outsider read history';
 exception when insufficient_privilege then null;
 end;
 perform set_config('request.jwt.claim.sub',u::text,true);
 if public.inventory_evidence_access(o,a,'upload')->>'allowed'<>'true'
    or public.inventory_evidence_access(o,a,'list')<>'[]'::jsonb then
   raise exception 'authorized evidence list or upload';
 end if;
 execute 'reset role';
 if not exists(select 1 from storage.buckets where id='inventory-asset-evidence' and public=false)
    or has_table_privilege('authenticated','public.inventory_asset_evidence','SELECT, INSERT, UPDATE, DELETE') then
   raise exception 'private evidence boundary';
 end if;
 insert into public.inventory_products(organization_id,id,scope,sku,name,category_id,unit,tracks_lots)
   values(o,lot_product,'operations','LOT-P','Stock con lotes',prod_cat,'unit',true);
 execute 'set local role authenticated';
 lot_id := (public.inventory_lot_create(o,gen_random_uuid(),loc,jsonb_build_object('product_id',lot_product,'lot_code','Cierre-2026'))->>'lot_id')::uuid;
 if public.inventory_lot_search(o,loc,'operations',lot_product,100,'CIERRE')->0->>'id'<>lot_id::text
    or public.inventory_lot_search(o,loc,'operations',lot_product,100,'NO MATCH')<>'[]'::jsonb then raise exception 'lot search'; end if;
 raise notice 'PASS group custody, thresholds, purchase and stock history, private evidence, lot search, seat and tenant boundaries';
end $$;

rollback;
