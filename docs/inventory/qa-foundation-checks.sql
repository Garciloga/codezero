begin;
do $$
declare a uuid:=gen_random_uuid(); b uuid:=gen_random_uuid(); ca uuid:=gen_random_uuid(); cb uuid:=gen_random_uuid(); pa uuid:=gen_random_uuid(); sa uuid:=gen_random_uuid(); n int:=0;
begin
 insert into public.organizations(id,name,active) values(a,'Inventory rollback QA A',true),(b,'Inventory rollback QA B',true);
 insert into public.inventory_categories(organization_id,id,scope,name) values(a,ca,'assets','TI'),(b,cb,'operations','Mercancía');
 insert into public.inventory_assets(organization_id,tag,name,category_id,manufacturer,serial) values(a,'QA-TEST','Laptop',ca,'Dell','SN-123');
 begin
  insert into public.inventory_assets(organization_id,tag,name,category_id,manufacturer,serial) values(a,'qa-test','Duplicado',ca,'Dell','SN-124');
  raise exception 'duplicate tag accepted';
 exception when unique_violation then n:=n+1; end;
 begin
  insert into public.inventory_assets(organization_id,tag,name,category_id,manufacturer,serial) values(a,'QA-OTHER','Duplicado',ca,'dell','sn-123');
  raise exception 'duplicate serial accepted';
 exception when unique_violation then n:=n+1; end;
 begin
  insert into public.inventory_products(organization_id,scope,sku,name,category_id,unit) values(a,'operations','X','Cross-tenant',cb,'piece');
  raise exception 'cross tenant category accepted';
 exception when foreign_key_violation then n:=n+1; end;
 begin
  insert into public.inventory_products(organization_id,scope,sku,name,category_id,unit) values(a,'operations','X','Cross scope',ca,'piece');
  raise exception 'cross scope category accepted';
 exception when foreign_key_violation then n:=n+1; end;
 insert into public.inventory_products(organization_id,id,scope,sku,name,category_id,unit) values(a,pa,'assets','QA-PAPER','Papel',ca,'piece');
 insert into public.inventory_suppliers(organization_id,id,name) values(b,sa,'Proveedor QA');
 begin
  insert into public.inventory_product_suppliers(organization_id,product_id,supplier_id) values(a,pa,sa);
  raise exception 'cross tenant supplier accepted';
 exception when foreign_key_violation then n:=n+1; end;
 begin
  insert into public.inventory_assets(organization_id,tag,name,category_id,manufacturer,serial,cost_minor) values(a,'COST','Costo sin moneda',ca,'Dell','COST',1);
  raise exception 'cost without currency accepted';
 exception when check_violation then n:=n+1; end;
 if n<>6 then raise exception 'unexpected test count %',n; end if;
end $$;
rollback;