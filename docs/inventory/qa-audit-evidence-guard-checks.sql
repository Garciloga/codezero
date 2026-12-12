begin;
-- Simulate the narrowly scoped server grant from the pending private bucket migration.
grant insert on public.inventory_asset_evidence to service_role;
do $$
declare o uuid:=gen_random_uuid(); o2 uuid:=gen_random_uuid(); u uuid:=gen_random_uuid(); v uuid:=gen_random_uuid(); e uuid:=gen_random_uuid(); x uuid:=gen_random_uuid(); b uuid:=gen_random_uuid(); a uuid:=gen_random_uuid(); c uuid:=gen_random_uuid(); lap uuid:=gen_random_uuid(); ch uuid:=gen_random_uuid(); f uuid:=gen_random_uuid(); r uuid:=gen_random_uuid(); src jsonb; res jsonb; rr uuid; ev uuid:=gen_random_uuid(); n int:=0; failed boolean;
begin
 insert into auth.users(id,email) values(u,u::text||'@example.invalid'),(v,v::text||'@example.invalid'),(e,e::text||'@example.invalid'),(x,x::text||'@example.invalid');
 insert into public.organizations(id,name,active) values(o,'Inventory documents QA rollback',true),(o2,'Inventory documents other QA rollback',true);
 insert into public.organization_memberships(organization_id,user_id,display_name,role) values(o,u,'QA admin','admin'),(o,v,'QA approver','admin'),(o,e,'QA employee','learner'),(o2,x,'QA outsider','owner');
 insert into public.tt_branches(id,organization_id,code,name,timezone,currency) values(b,o,'QA','QA branch','America/Mexico_City','MXN');
 insert into public.inventory_locations(organization_id,id,branch_id,code,name,kind) values(o,a,b,'A','Office A','warehouse');
 insert into public.inventory_categories(organization_id,id,scope,name) values(o,c,'assets','QA');
 insert into public.inventory_assets(organization_id,id,tag,name,category_id,manufacturer,model,serial) values(o,lap,'LAP','Laptop',c,'Brand','M1','SN-1'),(o,ch,'CHG','Charger',c,'Brand','C1','SN-CH');
 insert into public.inventory_asset_events(organization_id,asset_id,kind,expected_version,actor_id,location_id,reason) values(o,lap,'register',0,u,a,'QA'),(o,ch,'register',0,u,a,'QA');
 insert into public.organization_module_entitlements(organization_id,entitlement_key,seat_limit,valid_until,sources) values(o,'inventory_assets',5,now()+interval '1 day',array['qa']);
 insert into public.organization_module_seats(organization_id,entitlement_key,user_id,assigned_by) values(o,'inventory_assets',u,u),(o,'inventory_assets',v,u),(o,'inventory_assets',e,u);

 insert into public.inventory_location_grants(organization_id,user_id,location_id,scope,can_view,can_operate,can_view_cost) values(o,e,a,'assets',true,true,false);
 execute 'set local role service_role';
 insert into public.inventory_asset_evidence(organization_id,id,asset_id,kind,object_key,filename,mime_type,byte_size,sha256,recorded_by) values(o,ev,lap,'photo',o||'/'||lap||'/'||ev,'photo.png','image/png',100,repeat('a',64),e);n:=n+1;
 begin insert into public.inventory_asset_evidence(organization_id,id,asset_id,kind,object_key,filename,mime_type,byte_size,sha256,recorded_by) values(o,f,lap,'invoice',o||'/'||lap||'/'||f,'invoice.pdf','application/pdf',100,repeat('a',64),e);raise exception 'invoice without cost permission';exception when insufficient_privilege then n:=n+1;end;
 execute 'reset role';
 update public.inventory_location_grants set can_operate=false where organization_id=o and user_id=e and location_id=a and scope='assets';
 execute 'set local role service_role';
 begin insert into public.inventory_asset_evidence(organization_id,id,asset_id,kind,object_key,filename,mime_type,byte_size,sha256,recorded_by) values(o,f,lap,'photo',o||'/'||lap||'/'||f,'photo.png','image/png',100,repeat('a',64),e);raise exception 'revoked operation accepted';exception when insufficient_privilege then n:=n+1;end;
 execute 'reset role';
 update public.inventory_location_grants set can_operate=true,can_view_cost=true where organization_id=o and user_id=e and location_id=a and scope='assets';
 execute 'set local role service_role';
 insert into public.inventory_asset_evidence(organization_id,id,asset_id,kind,object_key,filename,mime_type,byte_size,sha256,recorded_by) values(o,f,lap,'invoice',o||'/'||lap||'/'||f,'invoice.pdf','application/pdf',100,repeat('a',64),e);n:=n+1;
 begin insert into public.inventory_asset_evidence(organization_id,id,asset_id,kind,object_key,filename,mime_type,byte_size,sha256,recorded_by) values(o,r,lap,'photo',o||'/'||lap||'/'||r,'photo.png','image/png',100,repeat('a',64),x);raise exception 'outsider accepted';exception when insufficient_privilege then n:=n+1;end;
 begin insert into public.inventory_asset_evidence(organization_id,id,asset_id,kind,object_key,filename,mime_type,byte_size,sha256,recorded_by) values(o,r,lap,'photo',o||'/'||lap||'/'||r,'photo.png','image/png',4194305,repeat('a',64),u);raise exception 'size cap ignored';exception when check_violation then n:=n+1;end;
 execute 'reset role';
 delete from public.organization_module_seats where organization_id=o and entitlement_key='inventory_assets' and user_id=e;
 execute 'set local role service_role';
 begin insert into public.inventory_asset_evidence(organization_id,id,asset_id,kind,object_key,filename,mime_type,byte_size,sha256,recorded_by) values(o,r,lap,'photo',o||'/'||lap||'/'||r,'photo.png','image/png',100,repeat('a',64),e);raise exception 'unseated actor accepted';exception when insufficient_privilege then n:=n+1;end;
 execute 'reset role';
 update public.organization_memberships set active=false where organization_id=o and user_id=v;
 execute 'set local role service_role';
 begin insert into public.inventory_asset_evidence(organization_id,id,asset_id,kind,object_key,filename,mime_type,byte_size,sha256,recorded_by) values(o,r,lap,'photo',o||'/'||lap||'/'||r,'photo.png','image/png',100,repeat('a',64),v);raise exception 'inactive actor accepted';exception when insufficient_privilege then n:=n+1;end;
 execute 'reset role';
 perform set_config('request.jwt.claim.sub',u::text,true);execute 'set local role authenticated';
 begin insert into public.inventory_asset_evidence(organization_id,id,asset_id,kind,object_key,filename,mime_type,byte_size,sha256,recorded_by) values(o,r,lap,'photo',o||'/'||lap||'/'||r,'photo.png','image/png',100,repeat('a',64),u);raise exception 'browser direct insert accepted';exception when insufficient_privilege then n:=n+1;end;
 execute 'reset role';
 if (select count(*) from public.inventory_asset_evidence where organization_id=o)<>2 then raise exception 'unexpected evidence records';end if;n:=n+1;
 if n<>10 then raise exception 'unexpected assertion count %',n;end if;
end $$;
rollback;