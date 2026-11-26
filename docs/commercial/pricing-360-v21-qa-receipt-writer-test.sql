-- QA ONLY: execute as dedicated NOLOGIN role via postgres SET ROLE, rollback fixtures.
do $qa$
declare a record;o uuid;k uuid:=gen_random_uuid();tag text:=replace(gen_random_uuid()::text,'-','');c text:='cus_QA'||tag;price text:='price_1UfyKq2M1CexOW4yxrm7K9KL';s timestamptz:=date_trunc('second',now())-interval '1 minute';e timestamptz:=s+interval '1 year';j jsonb;n int:=0;
begin
 if not exists(select 1 from pg_roles where rolname='garciloga_v21_qa_receipt_writer' and not rolcanlogin and not rolsuper and not rolbypassrls and not rolcreaterole and not rolcreatedb) then raise exception 'UNSAFE_ROLE';end if;n:=n+1;
 if exists(select 1 from unnest(array['anon','authenticated','service_role','authenticator']) x where pg_has_role(x,'garciloga_v21_qa_receipt_writer','MEMBER')) then raise exception 'ROLE_INHERITED';end if;n:=n+1;
 if exists(select 1 from unnest(array['anon','authenticated','service_role']) x where has_function_privilege(x,'codezero_private.pricing_v21_qa_persist_initial(uuid,uuid,text,text,text,text,text,text,integer,integer,bigint,bigint,timestamptz,timestamptz)','EXECUTE')) then raise exception 'APP_EXECUTE';end if;n:=n+1;
 if has_column_privilege('garciloga_v21_qa_receipt_writer','public.commercial_pricing_v21_qa_orders','organization_id','UPDATE') or has_column_privilege('garciloga_v21_qa_receipt_writer','public.commercial_pricing_v21_qa_orders','grants_entitlements','UPDATE') or has_table_privilege('garciloga_v21_qa_receipt_writer','public.commercial_pricing_v21_qa_orders','DELETE,INSERT') or has_table_privilege('garciloga_v21_qa_receipt_writer','public.commercial_pricing_v21_qa_receipts','DELETE,UPDATE') or has_table_privilege('garciloga_v21_qa_receipt_writer','public.organization_contracts','INSERT,UPDATE,DELETE') or has_table_privilege('garciloga_v21_qa_receipt_writer','public.commercial_plan_entitlements','INSERT,UPDATE,DELETE') then raise exception 'EXCESS_WRITE';end if;n:=n+1;
 if has_function_privilege('garciloga_v21_qa_receipt_writer','codezero_private.pricing_v21_qa_reserve_order(uuid,uuid,uuid,text,text,integer,text)','EXECUTE') then raise exception 'UNEXPECTED_RESERVE';end if;n:=n+1;
 select m.organization_id,m.user_id into a from public.organization_memberships m where m.active and m.role in ('owner','admin') and not exists(select 1 from public.platform_internal_organizations i where i.organization_id=m.organization_id and i.enabled) and not exists(select 1 from public.organization_contracts x where x.organization_id=m.organization_id and x.active and x.valid_until>now()) and not exists(select 1 from public.company_seat_orders x where x.organization_id=m.organization_id or x.free_organization_id=m.organization_id) and not exists(select 1 from public.commercial_pricing_v21_qa_orders q where q.organization_id=m.organization_id) and not exists(select 1 from public.commercial_pricing_v21_qa_customer_bindings q where q.organization_id=m.organization_id) order by m.organization_id,m.user_id limit 1;
 if not found then raise exception 'NO_FIXTURE';end if;
 begin
 perform codezero_private.pricing_v21_qa_bind_customer(a.organization_id,a.user_id,c);
 o:=codezero_private.pricing_v21_qa_reserve_order(a.organization_id,a.user_id,k,'360','year',5,'qa-v21-test-only-2026-11-26');
 perform codezero_private.pricing_v21_qa_bind_session(o,a.organization_id,a.user_id,'cs_test_QA'||tag,c,price,5,143040);
 perform set_config('role','garciloga_v21_qa_receipt_writer',true);
 if current_user<>'garciloga_v21_qa_receipt_writer' then raise exception 'ROLE_NOT_SET';end if;n:=n+1;
 j:=codezero_private.pricing_v21_qa_persist_initial(o,a.organization_id,'evt_QA'||tag,'in_QA'||tag,c,price,'cs_test_QA'||tag,'sub_QA'||tag,5,143040,0,715200,s,e);
 if j->>'outcome'<>'paid_pending_entitlements' or j->>'grantsEntitlements'<>'false' then raise exception 'ROLE_PERSIST';end if;n:=n+1;
 j:=codezero_private.pricing_v21_qa_persist_initial(o,a.organization_id,'evt_QA'||tag,'in_QA'||tag,c,price,'cs_test_QA'||tag,'sub_QA'||tag,5,143040,0,715200,s,e);
 if j->>'outcome'<>'duplicate' then raise exception 'ROLE_REPLAY';end if;n:=n+1;
 begin update public.commercial_pricing_v21_qa_orders set grants_entitlements=true where id=o;raise exception 'GRANT_WRITE_ALLOWED';exception when insufficient_privilege then null;end;n:=n+1;
 begin delete from public.commercial_pricing_v21_qa_receipts where order_id=o;raise exception 'RECEIPT_DELETE_ALLOWED';exception when insufficient_privilege then null;end;n:=n+1;
 perform set_config('role','none',true);
 raise exception using errcode='PZ002',message='ROLLBACK';
 exception when sqlstate 'PZ002' then null;end;
 if exists(select 1 from public.commercial_pricing_v21_qa_orders where request_key=k) or exists(select 1 from public.commercial_pricing_v21_qa_receipts where event_id='evt_QA'||tag) then raise exception 'RESIDUAL';end if;n:=n+1;
 if n<>11 then raise exception 'CERT_COUNT %',n;end if;
end $qa$;
select 'CERT_RESULT pass=11 fail=0; role restricted; fixtures rolled back' as certification;