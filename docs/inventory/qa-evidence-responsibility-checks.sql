begin;
do $$
declare o uuid:=gen_random_uuid(); u uuid:=gen_random_uuid(); v uuid:=gen_random_uuid(); b uuid:=gen_random_uuid(); a uuid:=gen_random_uuid(); c uuid:=gen_random_uuid(); x uuid:=gen_random_uuid(); y uuid:=gen_random_uuid(); e uuid:=gen_random_uuid(); f uuid:=gen_random_uuid(); r uuid:=gen_random_uuid(); pic uuid:=gen_random_uuid(); h text:=repeat('a',64); n int:=0;
begin
 insert into auth.users(id,email) values(u,u::text||'@example.invalid'),(v,v::text||'@example.invalid');
 insert into public.organizations(id,name,active) values(o,'Inventory evidence QA rollback',true);
 insert into public.organization_memberships(organization_id,user_id,display_name,role) values(o,u,'QA admin','admin'),(o,v,'QA employee','learner');
 insert into public.organization_module_entitlements(organization_id,entitlement_key,seat_limit,valid_until,sources) values(o,'inventory_assets',1,now()+interval '1 day',array['qa']);
 insert into public.organization_module_seats(organization_id,entitlement_key,user_id,assigned_by) values(o,'inventory_assets',u,u);
 insert into public.tt_branches(id,organization_id,code,name,timezone,currency) values(b,o,'QA','QA branch','America/Mexico_City','MXN');
 insert into public.inventory_locations(organization_id,id,branch_id,code,name,kind) values(o,a,b,'A','Warehouse A','warehouse');
 insert into public.inventory_categories(organization_id,id,scope,name) values(o,c,'assets','QA assets');
 insert into public.inventory_assets(organization_id,id,tag,name,category_id) values(o,x,'LAP','Laptop',c),(o,y,'CH','Charger',c);
 insert into public.inventory_asset_events(organization_id,asset_id,kind,expected_version,actor_id,location_id,reason) values(o,x,'register',0,u,a,'QA'),(o,y,'register',0,u,a,'QA');
 insert into public.inventory_asset_events(organization_id,id,asset_id,kind,expected_version,actor_id,location_id,custodian_id,reason) values(o,e,x,'assign',1,u,a,v,'QA');
 insert into public.emp_doc_files(id,organization_id,owner_user_id,object_path,filename,mime_type,byte_size,sha256,uploaded_by,uploaded_by_role,visibility,locked,locked_by)
 values(f,o,v,o::text||'/'||v::text||'/'||f::text||'.pdf','QA responsiva.pdf','application/pdf',100,h,u,'ADMIN','EMPLOYEE_VISIBLE',true,u);
 insert into public.emp_doc_signature_requests(id,organization_id,signer_user_id,file_id,kind,title,file_name,file_sha256,requested_by,requested_by_role)
 values(r,o,v,f,'SIGN','QA responsiva','QA responsiva.pdf',h,u,'ADMIN');
 begin insert into public.inventory_responsibility_documents(organization_id,event_id,signer_user_id,request_id,file_sha256,linked_by) values(o,e,u,r,h,u);raise exception 'wrong signer accepted';exception when check_violation then n:=n+1;end;
 begin insert into public.inventory_responsibility_documents(organization_id,event_id,signer_user_id,request_id,file_sha256,linked_by) values(o,e,v,r,repeat('b',64),u);raise exception 'wrong hash accepted';exception when check_violation then n:=n+1;end;
 begin insert into public.inventory_responsibility_documents(organization_id,event_id,signer_user_id,request_id,file_sha256,linked_by) values(o,e,v,r,h,v);raise exception 'wrong linker accepted';exception when check_violation then n:=n+1;end;
 insert into public.inventory_responsibility_documents(organization_id,event_id,signer_user_id,request_id,file_sha256,linked_by) values(o,e,v,r,h,u);
 if not exists(select 1 from public.inventory_responsibility_documents d join public.emp_doc_signature_requests q on q.id=d.request_id where d.organization_id=o and q.status='PENDING') then raise exception 'link mismatch';end if;n:=n+1;
 begin delete from public.inventory_responsibility_documents where organization_id=o;raise exception 'link deletion accepted';exception when sqlstate '55000' then n:=n+1;end;
 begin insert into public.inventory_asset_evidence(organization_id,id,asset_id,event_id,kind,object_key,filename,mime_type,byte_size,sha256,recorded_by) values(o,pic,y,e,'photo',o::text||'/'||y::text||'/'||pic::text,'QA.png','image/png',100,h,u);raise exception 'wrong event accepted';exception when check_violation then n:=n+1;end;
 begin insert into public.inventory_asset_evidence(organization_id,id,asset_id,event_id,kind,object_key,filename,mime_type,byte_size,sha256,recorded_by) values(o,pic,x,e,'photo','public/other.png','QA.png','image/png',100,h,u);raise exception 'wrong path accepted';exception when check_violation then n:=n+1;end;
 insert into public.inventory_asset_evidence(organization_id,id,asset_id,event_id,kind,object_key,filename,mime_type,byte_size,sha256,recorded_by) values(o,pic,x,e,'condition_photo',o::text||'/'||x::text||'/'||pic::text,'QA.png','image/png',100,h,u);n:=n+1;
 begin update public.inventory_asset_evidence set filename='changed.png' where organization_id=o and id=pic;raise exception 'metadata mutation accepted';exception when sqlstate '55000' then n:=n+1;end;
 execute 'set local role authenticated';
 begin perform count(*) from public.inventory_asset_evidence;raise exception 'direct evidence access accepted';exception when insufficient_privilege then n:=n+1;end;
 execute 'reset role';
 if n<>10 then raise exception 'unexpected count %',n;end if;
end $$;
rollback;