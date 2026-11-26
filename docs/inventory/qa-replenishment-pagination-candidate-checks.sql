-- REVIEW ONLY. Run after qa-replenishment-pagination-candidate.sql inside an outer rollback transaction.
do $$
declare o uuid:=gen_random_uuid(); o2 uuid:=gen_random_uuid(); u uuid:=gen_random_uuid(); w uuid:=gen_random_uuid(); x uuid:=gen_random_uuid(); b uuid:=gen_random_uuid(); la uuid:=gen_random_uuid(); lb uuid:=gen_random_uuid(); c uuid:=gen_random_uuid(); p uuid:=gen_random_uuid(); q uuid:=gen_random_uuid(); r uuid:=gen_random_uuid(); s uuid:=gen_random_uuid(); res jsonb; it jsonb; n int:=0; failed boolean; seen uuid[]:=array[]::uuid[]; page_ids uuid[]; cursor_id uuid; page_no int:=0; ac uuid:=gen_random_uuid(); asset uuid:=gen_random_uuid(); other_product uuid:=gen_random_uuid();
begin
 insert into auth.users(id,email) values(u,u::text||'@example.invalid'),(w,w::text||'@example.invalid'),(x,x::text||'@example.invalid');
 insert into public.organizations(id,name,active) values(o,'Inventory replenishment QA rollback',true),(o2,'Inventory replenishment other QA rollback',true);
 insert into public.organization_memberships(organization_id,user_id,display_name,role) values(o,u,'QA admin','admin'),(o,w,'QA clerk A','learner'),(o2,x,'QA outsider','owner');
 insert into public.tt_branches(id,organization_id,code,name,timezone,currency) values(b,o,'QA','QA branch','America/Mexico_City','MXN');
 insert into public.inventory_locations(organization_id,id,branch_id,code,name,kind) values(o,la,b,'A','Store A','warehouse'),(o,lb,b,'B','Store B','warehouse');
 insert into public.inventory_categories(organization_id,id,scope,name) values(o,c,'operations','QA');
 insert into public.inventory_products(organization_id,id,scope,sku,name,category_id,unit,unit_scale) values(o,p,'operations','P','Papel',c,'caja',0),(o,q,'operations','Q','Grapas',c,'caja',0),(o,r,'operations','R','Tóner',c,'pieza',0);
 insert into public.inventory_suppliers(organization_id,id,name,lead_days) values(o,s,'QA supplier',10);
 insert into public.inventory_product_suppliers(organization_id,product_id,supplier_id,pack_units,minimum_units,lead_days) values(o,r,s,12,24,4);
 insert into public.inventory_reorder_policies(organization_id,product_id,location_id,minimum_units,target_units,safety_units,lead_days) values(o,p,la,10,50,5,7),(o,p,lb,5,20,0,7),(o,r,la,5,20,0,4);
 insert into public.organization_module_entitlements(organization_id,entitlement_key,seat_limit,valid_until,sources) values(o,'inventory_operations',5,now()+interval '1 day',array['qa']);
 insert into public.organization_module_seats(organization_id,entitlement_key,user_id,assigned_by) values(o,'inventory_operations',u,u),(o,'inventory_operations',w,u);
 insert into public.inventory_location_grants(organization_id,user_id,location_id,scope,can_view) values(o,w,la,'operations',true);
 insert into public.inventory_stock_events(organization_id,product_id,location_id,kind,quantity,actor_id,reason,effective_at) values
  (o,p,la,'receive',100,u,'QA',now()-interval '85 days'),(o,p,la,'consume',60,u,'QA',now()-interval '60 days'),(o,p,la,'consume',30,u,'QA',now()-interval '10 days'),
  (o,p,lb,'receive',100,u,'QA',now()-interval '20 days'),(o,q,la,'receive',5,u,'QA',now()-interval '70 days');
 perform set_config('request.jwt.claim.sub',u::text,true);execute 'set local role authenticated';
 res:=public.inventory_replenishment_page(o,la,'operations');
 if (res->>'organization_id')::uuid is distinct from o then raise exception 'organization binding mismatch';end if;
 if res->>'read_only'<>'true' or jsonb_array_length(res->'products')<>3 then raise exception 'shape %',res;end if;n:=n+1;
 select e into it from jsonb_array_elements(res->'products') e where (e->>'id')::uuid=p;
 if (it->>'demand_90')::bigint<>90 or (it->>'demand_30')::bigint<>30 or (it->>'usable')::bigint<>10 or (it->>'reorder_point')::bigint<>13 or (it->>'need_units')::bigint<>40 then raise exception 'paper plan %',it;end if;n:=n+1;
 if it->>'recommendation'<>'transfer_first' or (it->'best_source'->>'units')::bigint<>80 or (it->'best_source'->>'location_id')::uuid<>lb then raise exception 'transfer first %',it;end if;n:=n+1;
 if (it->>'stockout_risk')::boolean is not false and (it->>'days_of_cover')::numeric>=7 then raise exception 'risk flag %',it;end if;n:=n+1;
 select e into it from jsonb_array_elements(res->'products') e where (e->>'id')::uuid=q;
 if it->>'recommendation'<>'low_rotation' then raise exception 'low rotation %',it;end if;n:=n+1;
 select e into it from jsonb_array_elements(res->'products') e where (e->>'id')::uuid=r;
 if it->>'recommendation'<>'purchase' or (it->>'need_units')::bigint<>20 or (it->'best_supplier'->>'pack_units')::bigint<>12 or it->>'trend'<>'short_history' or it->'daily_demand'<>'null'::jsonb then raise exception 'purchase %',it;end if;n:=n+1;
 if jsonb_array_length(res->'inconsistencies')<>0 then raise exception 'false inconsistency %',res->'inconsistencies';end if;n:=n+1;
 perform set_config('request.jwt.claim.sub',w::text,true);
 res:=public.inventory_replenishment_page(o,la,'operations');
 if (res->>'organization_id')::uuid is distinct from o then raise exception 'organization binding mismatch';end if;
 select e into it from jsonb_array_elements(res->'products') e where (e->>'id')::uuid=p;
 if it->>'recommendation'<>'purchase' or it->'best_source'<>'null'::jsonb then raise exception 'clerk saw invisible location %',it;end if;n:=n+1;
 failed:=false;begin perform public.inventory_replenishment_page(o,lb,'operations');exception when insufficient_privilege then failed:=true;end;
 if not failed then raise exception 'clerk read other location';end if;n:=n+1;
 perform set_config('request.jwt.claim.sub',x::text,true);
 failed:=false;begin perform public.inventory_replenishment_page(o,la,'operations');exception when insufficient_privilege then failed:=true;end;
 if not failed then raise exception 'outsider read';end if;n:=n+1;
 execute 'reset role';
 if n<>10 then raise exception 'unexpected original count %',n;end if;
 insert into public.inventory_products(organization_id,scope,sku,name,category_id,unit,unit_scale)
 select o,'operations','CAP-'||g,'AA-'||lpad(g::text,3,'0'),c,'pieza',0 from generate_series(1,200) g;
 insert into public.inventory_reorder_policies(organization_id,product_id,location_id,minimum_units,target_units,safety_units,lead_days)
 select o,id,la,1,10,0,7 from public.inventory_products where organization_id=o and sku like 'CAP-%';
 insert into public.inventory_products(organization_id,id,scope,sku,name,category_id,unit,unit_scale) values(o,other_product,'operations','OTHER','Other location',c,'pieza',0);
 insert into public.inventory_reorder_policies(organization_id,product_id,location_id,minimum_units,target_units,safety_units,lead_days) values(o,other_product,lb,1,10,0,7);
 perform set_config('request.jwt.claim.sub',u::text,true);execute 'set local role authenticated';
 loop
  page_no:=page_no+1;
  if page_no>3 then raise exception 'nonterminating pagination';end if;
  res:=public.inventory_replenishment_page(o,la,'operations',cursor_id,100);
 if (res->>'organization_id')::uuid is distinct from o then raise exception 'organization binding mismatch';end if;
  select array_agg((e->>'id')::uuid) into page_ids from jsonb_array_elements(res->'products') e;
  if (res->>'product_count')::int is distinct from 203 or cardinality(page_ids) is distinct from (case when page_no<3 then 100 else 3 end) or seen && page_ids then raise exception 'page coverage mismatch';end if;
  if (res->>'has_more_products')::boolean is distinct from (page_no<3) then raise exception 'has_more mismatch';end if;
  if (res->>'warranty_alert_days') is not null then raise exception 'operations warranty horizon';end if;
  seen:=seen||page_ids;cursor_id:=(res->>'next_cursor')::uuid;
  exit when cursor_id is null;
 end loop;
 if cardinality(seen)<>203 or not (r=any(seen)) or other_product=any(seen) then raise exception 'missing product or scope leak';end if;n:=n+1;
 failed:=false;begin perform public.inventory_replenishment_page(o,la,'operations',other_product,100);exception when invalid_parameter_value then failed:=true;end;
 if not failed then raise exception 'foreign location cursor accepted';end if;n:=n+1;
 failed:=false;begin perform public.inventory_replenishment_page(o,la,'operations',null,101);exception when invalid_parameter_value then failed:=true;end;
 if not failed then raise exception 'oversized page accepted';end if;n:=n+1;
 execute 'reset role';
 if has_function_privilege('anon','public.inventory_replenishment_page(uuid,uuid,text,uuid,integer)','EXECUTE') or has_function_privilege('anon','codezero_private.inventory_replenishment_page(uuid,uuid,text,uuid,integer)','EXECUTE') then raise exception 'anonymous execution';end if;n:=n+1;
 insert into public.inventory_categories(organization_id,id,scope,name) values(o,ac,'assets','QA assets');
 insert into public.organization_module_entitlements(organization_id,entitlement_key,seat_limit,valid_until,sources) values(o,'inventory_assets',1,now()+interval '1 day',array['qa']);
 insert into public.organization_module_seats(organization_id,entitlement_key,user_id,assigned_by) values(o,'inventory_assets',u,u);
 insert into public.inventory_assets(organization_id,id,tag,name,category_id,warranty_until) values(o,asset,'QA-W','Warranty asset',ac,((now() at time zone 'America/Mexico_City')::date+40));
 insert into public.inventory_asset_events(organization_id,asset_id,kind,expected_version,actor_id,location_id,reason) values(o,asset,'register',0,u,la,'QA');
 execute 'set local role authenticated';
 res:=public.inventory_replenishment_page(o,la,'assets');
 if (res->>'organization_id')::uuid is distinct from o then raise exception 'organization binding mismatch';end if;
 if (res->>'warranty_alert_days')::int is distinct from 30 or jsonb_array_length(res->'warranties_expiring')<>0 then raise exception 'default horizon';end if;n:=n+1;
 perform public.inventory_settings_update(o,gen_random_uuid(),'assets','parameters',jsonb_build_object('warranty_alert_days',45));
 res:=public.inventory_replenishment_page(o,la,'assets');
 if (res->>'organization_id')::uuid is distinct from o then raise exception 'organization binding mismatch';end if;
 if (res->>'warranty_alert_days')::int is distinct from 45 or not exists(select 1 from jsonb_array_elements(res->'warranties_expiring') e where (e->>'id')::uuid=asset) then raise exception 'configured horizon';end if;n:=n+1;
 execute 'reset role';
 if n<>16 then raise exception 'unexpected count %',n;end if;
end $$;
