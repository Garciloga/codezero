begin;
-- QA only: all fixture changes and the simulated permissive policy roll back.
-- No upload, deletion or modification of physical Storage objects is performed.
create policy inventory_audit_probe_permissive on storage.objects
as permissive for insert to anon,authenticated
with check (bucket_id='inventory-asset-evidence' and name='__qa_rollback_probe__');
do $$
declare n int:=0; o uuid:=gen_random_uuid(); u uuid:=gen_random_uuid(); v uuid:=gen_random_uuid(); internal_o uuid; internal_u uuid; result boolean;
begin
 if not exists(select 1 from storage.buckets where id='inventory-asset-evidence' and not public and file_size_limit=4194304 and allowed_mime_types @> array['image/jpeg','image/png','application/pdf']::text[]) then raise exception 'bucket boundary incorrect';end if;n:=n+1;
 if not exists(select 1 from pg_policies where schemaname='storage' and tablename='objects' and policyname='inventory_evidence_server_only' and permissive='RESTRICTIVE' and cmd='ALL' and roles @> array['anon','authenticated']::name[]) then raise exception 'missing restrictive policy';end if;n:=n+1;
 execute 'set local role anon';
 begin insert into storage.objects(bucket_id,name) values('inventory-asset-evidence','__qa_rollback_probe__');raise exception 'anon direct object insert accepted';exception when insufficient_privilege then n:=n+1;end;
 execute 'reset role';
 execute 'set local role authenticated';
 begin insert into storage.objects(bucket_id,name) values('inventory-asset-evidence','__qa_rollback_probe__');raise exception 'authenticated direct object insert accepted';exception when insufficient_privilege then n:=n+1;end;
 execute 'reset role';
 if has_table_privilege('anon','public.inventory_asset_evidence','INSERT,SELECT,UPDATE,DELETE') or has_table_privilege('authenticated','public.inventory_asset_evidence','INSERT,SELECT,UPDATE,DELETE') or not has_table_privilege('service_role','public.inventory_asset_evidence','INSERT') then raise exception 'metadata privilege mismatch';end if;n:=n+1;
 if has_function_privilege('authenticated','public.inventory_responsiva_attest(uuid,uuid,text,bigint)','EXECUTE') or not has_function_privilege('service_role','public.inventory_responsiva_attest(uuid,uuid,text,bigint)','EXECUTE') then raise exception 'attestation privilege mismatch';end if;n:=n+1;
 if (select count(*) from public.commercial_modules where key in ('inventory_assets','inventory_operations') and not active and seat_based and entitlement_keys=array[key])<>2 then raise exception 'commercial catalog unexpectedly active or invalid';end if;n:=n+1;
 -- Read the existing QA internal organization only; never change the singleton.
 select i.organization_id,i.platform_owner_id into strict internal_o,internal_u from public.platform_internal_organizations i join public.organizations g on g.id=i.organization_id and g.active join public.organization_memberships m on m.organization_id=i.organization_id and m.user_id=i.platform_owner_id and m.active and m.role='owner' where i.enabled;
 perform set_config('request.jwt.claim.sub',internal_u::text,true);execute 'set local role authenticated';
 if public.inventory_module_access(internal_o,'assets') is distinct from true or public.inventory_module_access(internal_o,'operations') is distinct from true then raise exception 'internal owner exception missing';end if;n:=n+1;
 execute 'reset role';
 insert into auth.users(id,email) values(u,u::text||'@example.invalid'),(v,v::text||'@example.invalid');
 insert into public.organizations(id,name,active) values(o,'Inventory commercial boundary QA rollback',true);
 insert into public.organization_memberships(organization_id,user_id,display_name,role) values(o,u,'QA ordinary owner','owner'),(o,v,'QA admin','admin');
 perform set_config('request.jwt.claim.sub',u::text,true);execute 'set local role authenticated';
 if public.inventory_module_access(o,'assets') or public.inventory_module_access(o,'operations') or public.inventory_module_access(internal_o,'assets') then raise exception 'ordinary owner bypassed entitlement or tenant boundary';end if;n:=n+1;
 execute 'reset role';
 insert into public.organization_module_entitlements(organization_id,entitlement_key,seat_limit,valid_until,sources) values(o,'inventory_assets',1,now()+interval '1 day',array['qa']);
 execute 'set local role authenticated';
 if public.inventory_module_access(o,'assets') then raise exception 'entitlement without seat accepted';end if;n:=n+1;
 execute 'reset role';
 insert into public.organization_module_seats(organization_id,entitlement_key,user_id,assigned_by) values(o,'inventory_assets',u,u);
 execute 'set local role authenticated';
 if not public.inventory_module_access(o,'assets') or public.inventory_module_access(o,'operations') then raise exception 'independent module gating failed';end if;n:=n+1;
 execute 'reset role';
 delete from public.organization_module_seats where organization_id=o and entitlement_key='inventory_assets' and user_id=u;
 execute 'set local role authenticated';
 if public.inventory_module_access(o,'assets') then raise exception 'seat revocation ignored';end if;n:=n+1;
 execute 'reset role';
 if n<>12 then raise exception 'unexpected assertion count %',n;end if;
end $$;
rollback;
