-- QA ONLY. SET ROLE fixture, all data writes rolled back.
do $qa$
declare a record;o uuid;k uuid:=gen_random_uuid();tag text:=replace(gen_random_uuid()::text,'-','');c text:='cus_QA'||tag;price text:='price_1UfyKq2M1CexOW4yxrm7K9KL';s timestamptz:=date_trunc('second',now())-interval '1 minute';e timestamptz:=s+interval '1 year';j jsonb;n int:=0;
begin
 if not exists(select 1 from pg_roles where rolname='garciloga_v21_qa_webhook' and not rolcanlogin and not rolsuper and not rolbypassrls and not rolcreaterole and not rolcreatedb and not rolinherit) then raise exception 'UNSAFE_ROLE';end if;n:=n+1;
 if not exists(select 1 from pg_proc p join pg_roles r on r.oid=p.proowner where p.oid='codezero_private.pricing_v21_qa_webhook_commit(uuid,uuid,text,text,text,text,text,text,integer,integer,bigint,bigint,timestamptz,timestamptz)'::regprocedure and p.prosecdef and r.rolname='garciloga_v21_qa_receipt_writer' and not r.rolbypassrls and not r.rolcanlogin) then raise exception 'UNSAFE_OWNER';end if;n:=n+1;
 if exists(select 1 from unnest(array['anon','authenticated','service_role','authenticator']) x where has_function_privilege(x,'codezero_private.pricing_v21_qa_webhook_commit(uuid,uuid,text,text,text,text,text,text,integer,integer,bigint,bigint,timestamptz,timestamptz)','EXECUTE') or pg_has_role(x,'garciloga_v21_qa_webhook','MEMBER')) then raise exception 'APP_ACCESS';end if;n:=n+1;
 if has_function_privilege('garciloga_v21_qa_webhook','codezero_private.pricing_v21_qa_persist_initial(uuid,uuid,text,text,text,text,text,text,integer,integer,bigint,bigint,timestamptz,timestamptz)','EXECUTE') or pg_has_role('garciloga_v21_qa_webhook','garciloga_v21_qa_receipt_writer','MEMBER') or has_schema_privilege('garciloga_v21_qa_receipt_writer','codezero_private','CREATE') then raise exception 'BYPASS';end if;n:=n+1;
 if has_table_privilege('garciloga_v21_qa_webhook','public.commercial_pricing_v21_qa_orders','SELECT,INSERT,UPDATE,DELETE') or has_any_column_privilege('garciloga_v21_qa_webhook','public.commercial_pricing_v21_qa_receipts','SELECT,INSERT,UPDATE') then raise exception 'TABLE_ACCESS';end if;n:=n+1;
 select m.organization_id,m.user_id into a from public.organization_memberships m where m.active and m.role in ('owner','admin') and not exists(select 1 from public.platform_internal_organizations i where i.organization_id=m.organization_id and i.enabled) and not exists(select 1 from public.organization_contracts x where x.organization_id=m.organization_id and x.active and x.valid_until>now()) and not exists(select 1 from public.company_seat_orders x where x.organization_id=m.organization_id or x.free_organization_id=m.organization_id) and not exists(select 1 from public.commercial_pricing_v21_qa_orders q where q.organization_id=m.organization_id) and not exists(select 1 from public.commercial_pricing_v21_qa_customer_bindings q where q.organization_id=m.organization_id) order by m.organization_id,m.user_id limit 1;
 if not found then raise exception 'NO_FIXTURE';end if;
 begin
 perform codezero_private.pricing_v21_qa_bind_customer(a.organization_id,a.user_id,c);
 o:=codezero_private.pricing_v21_qa_reserve_order(a.organization_id,a.user_id,k,'360','year',5,'qa-v21-test-only-2026-11-26');
 perform codezero_private.pricing_v21_qa_bind_session(o,a.organization_id,a.user_id,'cs_test_QA'||tag,c,price,5,143040);
 perform set_config('role','garciloga_v21_qa_webhook',true);
 begin perform 1 from public.commercial_pricing_v21_qa_orders;raise exception 'DIRECT_READ';exception when insufficient_privilege then null;end;n:=n+1;
 j:=codezero_private.pricing_v21_qa_webhook_commit(o,a.organization_id,'evt_QA'||tag,'in_QA'||tag,c,price,'cs_test_QA'||tag,'sub_QA'||tag,5,143040,0,715200,s,e);
 if j->>'outcome'<>'paid_pending_entitlements' or j->>'grantsEntitlements'<>'false' then raise exception 'PERSIST';end if;n:=n+1;
 j:=codezero_private.pricing_v21_qa_webhook_commit(o,a.organization_id,'evt_QA'||tag,'in_QA'||tag,c,price,'cs_test_QA'||tag,'sub_QA'||tag,5,143040,0,715200,s,e);
 if j->>'outcome'<>'duplicate' then raise exception 'REPLAY';end if;n:=n+1;
 begin perform codezero_private.pricing_v21_qa_webhook_commit(o,gen_random_uuid(),'evt_QA'||tag,'in_QA'||tag,c,price,'cs_test_QA'||tag,'sub_QA'||tag,5,143040,0,715200,s,e);raise exception 'CROSS_TENANT';exception when invalid_parameter_value then null;end;n:=n+1;
 perform set_config('role','none',true);
 raise exception using errcode='PZ002',message='ROLLBACK';
 exception when sqlstate 'PZ002' then null;end;
 if exists(select 1 from public.commercial_pricing_v21_qa_orders where request_key=k) or exists(select 1 from public.commercial_pricing_v21_qa_receipts where event_id='evt_QA'||tag) then raise exception 'RESIDUAL';end if;n:=n+1;
 if n<>10 then raise exception 'CERT_COUNT %',n;end if;
end $qa$;
select 'CERT_RESULT pass=10 fail=0; execution-only identity; fixtures rolled back' as certification;