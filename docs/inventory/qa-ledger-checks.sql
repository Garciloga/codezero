begin;
do $$
declare o uuid:=gen_random_uuid(); u uuid:=gen_random_uuid(); b uuid:=gen_random_uuid(); a uuid:=gen_random_uuid(); z uuid:=gen_random_uuid(); c uuid:=gen_random_uuid(); ac uuid:=gen_random_uuid(); p uuid:=gen_random_uuid(); ast uuid:=gen_random_uuid(); r uuid:=gen_random_uuid(); t uuid:=gen_random_uuid(); e uuid:=gen_random_uuid(); n int:=0;
begin
 insert into auth.users(id,email) values(u,u::text||'@example.invalid');
 insert into public.organizations(id,name,active) values(o,'Inventory ledger QA rollback',true);
 insert into public.organization_memberships(organization_id,user_id,display_name,role) values(o,u,'QA actor','owner');
 insert into public.tt_branches(id,organization_id,code,name,timezone,currency) values(b,o,'QA','QA branch','America/Mexico_City','MXN');
 insert into public.inventory_locations(organization_id,id,branch_id,code,name,kind) values(o,a,b,'A','Warehouse A','warehouse'),(o,z,b,'B','Warehouse B','warehouse');
 insert into public.inventory_categories(organization_id,id,scope,name) values(o,c,'operations','QA products'),(o,ac,'assets','QA assets');
 insert into public.inventory_products(organization_id,id,scope,sku,name,category_id,unit) values(o,p,'operations','QA','QA product',c,'piece');
 insert into public.inventory_assets(organization_id,id,tag,name,category_id) values(o,ast,'QA','QA asset',ac);
 insert into public.inventory_stock_events(organization_id,id,product_id,location_id,kind,quantity,actor_id,reason) values(o,e,p,a,'receive',100,u,'QA');
 insert into public.inventory_stock_events(organization_id,product_id,location_id,kind,quantity,actor_id,reason) values(o,p,a,'sale',30,u,'QA');
 insert into public.inventory_stock_events(organization_id,product_id,location_id,kind,quantity,actor_id,reason,reference_id) values(o,p,a,'reserve',10,u,'QA',r);
 if not exists(select 1 from public.inventory_stock_balances where organization_id=o and location_id=a and physical=70 and available=60) then raise exception 'incorrect available';end if;n:=n+1;
 begin
 insert into public.inventory_stock_events(organization_id,product_id,location_id,kind,quantity,actor_id,reason) values(o,p,a,'sale',61,u,'QA');
 raise exception 'oversell accepted';exception when check_violation then n:=n+1;end;
 insert into public.inventory_stock_events(organization_id,product_id,location_id,kind,quantity,actor_id,reason,reference_id,destination_id) values(o,p,a,'dispatch',20,u,'QA',t,z);
 insert into public.inventory_stock_events(organization_id,product_id,location_id,kind,quantity,actor_id,reason,reference_id) values(o,p,z,'transfer_receive',7,u,'QA',t);
 if not exists(select 1 from public.inventory_transfers where organization_id=o and id=t and remaining=13) or not exists(select 1 from public.inventory_stock_balances where organization_id=o and location_id=z and physical=7) then raise exception 'transfer mismatch';end if;n:=n+1;
 begin
 insert into public.inventory_stock_events(organization_id,product_id,location_id,kind,quantity,actor_id,reason,reference_id) values(o,p,z,'transfer_receive',14,u,'QA',t);
 raise exception 'excess receipt accepted';exception when check_violation then n:=n+1;end;
 insert into public.inventory_stock_events(organization_id,product_id,location_id,kind,quantity,actor_id,reason,reference_id) values(o,p,a,'fulfill',4,u,'QA',r),(o,p,a,'release',6,u,'QA',r);
 if not exists(select 1 from public.inventory_stock_balances where organization_id=o and location_id=a and physical=46 and reserved=0) then raise exception 'reservation mismatch';end if;n:=n+1;
 begin
 insert into public.inventory_stock_events(organization_id,id,product_id,location_id,kind,quantity,actor_id,reason) values(o,e,p,a,'receive',100,u,'QA');
 raise exception 'duplicate accepted';exception when unique_violation then n:=n+1;end;
 begin
 update public.inventory_stock_events set quantity=1 where organization_id=o and id=e;
 raise exception 'mutation accepted';exception when sqlstate '55000' then n:=n+1;end;
 begin
 delete from public.inventory_stock_events where organization_id=o and id=e;
 raise exception 'deletion accepted';exception when sqlstate '55000' then n:=n+1;end;
 insert into public.inventory_asset_events(organization_id,asset_id,kind,expected_version,actor_id,location_id,reason) values(o,ast,'register',0,u,a,'QA');
 insert into public.inventory_asset_events(organization_id,asset_id,kind,expected_version,actor_id,location_id,custodian_id,reason) values(o,ast,'assign',1,u,a,u,'QA');
 if not exists(select 1 from public.inventory_asset_custody where organization_id=o and asset_id=ast and status='assigned' and custodian_id=u and version=2) then raise exception 'assignment mismatch';end if;n:=n+1;
 begin
 insert into public.inventory_asset_events(organization_id,asset_id,kind,expected_version,actor_id,location_id,custodian_id,reason) values(o,ast,'assign',2,u,a,u,'QA');
 raise exception 'double assignment accepted';exception when check_violation then n:=n+1;end;
 begin
 insert into public.inventory_asset_events(organization_id,asset_id,kind,expected_version,actor_id,reason,approval_ref) values(o,ast,'retire',2,u,'QA','approval');
 raise exception 'retirement accepted';exception when check_violation then n:=n+1;end;
 insert into public.inventory_asset_events(organization_id,asset_id,kind,expected_version,actor_id,location_id,custodian_id,condition,reason) values(o,ast,'return',2,u,a,u,'damaged','QA');
 if not exists(select 1 from public.inventory_asset_custody where organization_id=o and asset_id=ast and status='stored' and custodian_id is null and condition='damaged' and version=3) then raise exception 'return mismatch';end if;n:=n+1;
 begin
 insert into public.inventory_asset_events(organization_id,asset_id,kind,expected_version,actor_id,location_id,custodian_id,reason) values(o,ast,'assign',3,u,a,u,'QA');
 raise exception 'damaged assignment accepted';exception when check_violation then n:=n+1;end;
 if n<>13 then raise exception 'unexpected test count %',n;end if;
end $$;
rollback;