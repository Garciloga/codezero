begin;
do $$
declare o uuid:=gen_random_uuid(); other_o uuid:=gen_random_uuid(); u uuid:=gen_random_uuid(); b uuid:=gen_random_uuid(); a uuid:=gen_random_uuid(); c uuid:=gen_random_uuid(); p uuid:=gen_random_uuid(); res uuid:=gen_random_uuid(); s record; n int:=0;
begin
 insert into auth.users(id,email) values(u,u::text||'@example.invalid');
 insert into public.organizations(id,name,active) values(o,'Inventory analytics QA rollback',true),(other_o,'Inventory empty QA rollback',true);
 insert into public.organization_memberships(organization_id,user_id,display_name,role) values(o,u,'QA actor','owner');
 insert into public.tt_branches(id,organization_id,code,name,timezone,currency) values(b,o,'QA','QA branch','America/Mexico_City','MXN');
 insert into public.inventory_locations(organization_id,id,branch_id,code,name,kind) values(o,a,b,'A','Warehouse A','warehouse');
 insert into public.inventory_categories(organization_id,id,scope,name) values(o,c,'operations','QA products');
 insert into public.inventory_products(organization_id,id,scope,sku,name,category_id,unit) values(o,p,'operations','QA','QA product',c,'piece');
 insert into public.inventory_stock_events(organization_id,product_id,location_id,kind,quantity,actor_id,reason,effective_at)
 values(o,p,a,'receive',100,u,'QA','2026-11-01T00:00:00Z'),(o,p,a,'sale',20,u,'QA','2026-11-02T00:00:00Z'),(o,p,a,'consume',10,u,'QA','2026-11-02T00:00:00Z'),(o,p,a,'waste',3,u,'QA','2026-11-02T00:00:00Z'),(o,p,a,'customer_return',2,u,'QA','2026-11-02T00:00:00Z'),(o,p,a,'sale',7,u,'QA','2026-11-03T00:00:00Z');
 select * into strict s from codezero_private.inventory_consumption_summary(o,'2026-11-01T00:00:00Z','2026-11-03T00:00:00Z');
 if s.sales<>20 or s.consumption<>10 or s.waste<>3 or s.customer_returns<>2 or s.received<>100 or s.movement_count<>5 then raise exception 'analytics mismatch';end if;n:=n+1;
 if exists(select 1 from codezero_private.inventory_consumption_summary(other_o,'2026-11-01T00:00:00Z','2026-11-03T00:00:00Z')) then raise exception 'tenant leakage';end if;n:=n+1;
 if exists(select 1 from codezero_private.inventory_consumption_summary(o,'2026-12-01T00:00:00Z','2026-12-03T00:00:00Z')) then raise exception 'invented history';end if;n:=n+1;
 begin perform * from codezero_private.inventory_consumption_summary(o,'2026-11-03T00:00:00Z','2026-11-01T00:00:00Z');raise exception 'invalid interval accepted';exception when invalid_parameter_value then n:=n+1;end;
 if n<>4 then raise exception 'unexpected test count %',n;end if;
end $$;
rollback;