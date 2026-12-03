-- QA ONLY: execute as webhook identity; rollback synthetic fixtures.
do $qa$
declare a record;o uuid;k uuid:=gen_random_uuid();tag text:=replace(gen_random_uuid()::text,'-','');c text:='cus_QA'||tag;price text:='price_1UfyKq2M1CexOW4yxrm7K9KL';j jsonb;n int:=0;
begin
 if not exists(select 1 from pg_proc p join pg_roles r on r.oid=p.proowner where p.oid='codezero_private.pricing_v21_qa_webhook_order(uuid,uuid)'::regprocedure and p.prosecdef and r.rolname='garciloga_v21_qa_receipt_writer' and not r.rolbypassrls and not r.rolcanlogin) then raise exception 'UNSAFE_OWNER';end if;n:=n+1;
 if exists(select 1 from unnest(array['anon','authenticated','service_role','authenticator']) x where has_function_privilege(x,'codezero_private.pricing_v21_qa_webhook_order(uuid,uuid)','EXECUTE')) then raise exception 'APP_EXECUTE';end if;n:=n+1;
 select m.organization_id,m.user_id into a from public.organization_memberships m where m.active and m.role in ('owner','admin') and not exists(select 1 from public.platform_internal_organizations i where i.organization_id=m.organization_id and i.enabled) and not exists(select 1 from public.organization_contracts x where x.organization_id=m.organization_id and x.active and x.valid_until>now()) and not exists(select 1 from public.company_seat_orders x where x.organization_id=m.organization_id or x.free_organization_id=m.organization_id) and not exists(select 1 from public.commercial_pricing_v21_qa_orders q where q.organization_id=m.organization_id) and not exists(select 1 from public.commercial_pricing_v21_qa_customer_bindings q where q.organization_id=m.organization_id) order by m.organization_id,m.user_id limit 1;
 if not found then raise exception 'NO_FIXTURE';end if;
 begin
 perform codezero_private.pricing_v21_qa_bind_customer(a.organization_id,a.user_id,c);
 o:=codezero_private.pricing_v21_qa_reserve_order(a.organization_id,a.user_id,k,'360','year',5,'qa-v21-test-only-2026-11-26');
 perform set_config('role','garciloga_v21_qa_webhook',true);
 if codezero_private.pricing_v21_qa_webhook_order(o,a.organization_id) is not null then raise exception 'RESERVED_VISIBLE';end if;n:=n+1;
 perform set_config('role','none',true);
 perform codezero_private.pricing_v21_qa_bind_session(o,a.organization_id,a.user_id,'cs_test_QA'||tag,c,price,5,143040);
 perform set_config('role','garciloga_v21_qa_webhook',true);
 j:=codezero_private.pricing_v21_qa_webhook_order(o,a.organization_id);
 if j is null or j->>'id'<>o::text or j->>'organizationId'<>a.organization_id::text or j->>'customerId'<>c or j->>'priceId'<>price or j->>'status'<>'session_bound' or j->>'managerVerified'<>'true' or j->>'consentVerified'<>'true' or j->>'grantsEntitlements'<>'false' then raise exception 'LOADER_MISMATCH';end if;n:=n+1;
 if codezero_private.pricing_v21_qa_webhook_order(o,gen_random_uuid()) is not null then raise exception 'CROSS_TENANT';end if;n:=n+1;
 if codezero_private.pricing_v21_qa_webhook_order(gen_random_uuid(),a.organization_id) is not null then raise exception 'UNKNOWN_ORDER';end if;n:=n+1;
 begin perform 1 from public.commercial_pricing_v21_qa_orders;raise exception 'DIRECT_READ';exception when insufficient_privilege then null;end;n:=n+1;
 perform set_config('role','none',true);
 begin
 delete from public.commercial_pricing_v21_qa_order_consents where order_id=o;
 perform set_config('role','garciloga_v21_qa_webhook',true);
 if codezero_private.pricing_v21_qa_webhook_order(o,a.organization_id) is not null then raise exception 'MISSING_CONSENT_VISIBLE';end if;n:=n+1;
 perform set_config('role','none',true);
 raise exception using errcode='PZ003',message='RESTORE_CONSENT';
 exception when sqlstate 'PZ003' then null;end;
 perform set_config('role','garciloga_v21_qa_webhook',true);
 if codezero_private.pricing_v21_qa_webhook_order(o,a.organization_id) is null then raise exception 'CONSENT_NOT_RESTORED';end if;n:=n+1;
 perform set_config('role','none',true);
 raise exception using errcode='PZ002',message='ROLLBACK';
 exception when sqlstate 'PZ002' then null;end;
 if exists(select 1 from public.commercial_pricing_v21_qa_orders where request_key=k) then raise exception 'RESIDUAL';end if;n:=n+1;
 if n<>10 then raise exception 'CERT_COUNT %',n;end if;
end $qa$;
select 'CERT_RESULT pass=10 fail=0; restricted order loader; fixtures rolled back' as certification;