begin;
do $$
declare o uuid:=gen_random_uuid(); o2 uuid:=gen_random_uuid(); u uuid:=gen_random_uuid(); w uuid:=gen_random_uuid(); x uuid:=gen_random_uuid(); b uuid:=gen_random_uuid(); la uuid:=gen_random_uuid(); lb uuid:=gen_random_uuid(); c uuid:=gen_random_uuid(); p uuid:=gen_random_uuid(); q uuid:=gen_random_uuid(); r uuid:=gen_random_uuid(); s uuid:=gen_random_uuid(); res jsonb; it jsonb; n int:=0; failed boolean;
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
 res:=public.inventory_replenishment(o,la,'operations');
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
 res:=public.inventory_replenishment(o,la,'operations');
 select e into it from jsonb_array_elements(res->'products') e where (e->>'id')::uuid=p;
 if it->>'recommendation'<>'purchase' or it->'best_source'<>'null'::jsonb then raise exception 'clerk saw invisible location %',it;end if;n:=n+1;
 failed:=false;begin perform public.inventory_replenishment(o,lb,'operations');exception when insufficient_privilege then failed:=true;end;
 if not failed then raise exception 'clerk read other location';end if;n:=n+1;
 perform set_config('request.jwt.claim.sub',x::text,true);
 failed:=false;begin perform public.inventory_replenishment(o,la,'operations');exception when insufficient_privilege then failed:=true;end;
 if not failed then raise exception 'outsider read';end if;n:=n+1;
 execute 'reset role';
 if n<>10 then raise exception 'unexpected count %',n;end if;
end $$;
rollback;
