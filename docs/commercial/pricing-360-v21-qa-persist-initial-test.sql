-- QA ONLY: synthetic order, receipt and replay, rolled back.
do $qa$
declare a record; o uuid; k uuid:=gen_random_uuid(); tag text:=replace(gen_random_uuid()::text,'-',''); c text:='cus_QA'||tag; price text:='price_1UfyKq2M1CexOW4yxrm7K9KL'; s timestamptz:=date_trunc('second',now())-interval '1 minute'; e timestamptz:=s+interval '1 year'; j jsonb; n int:=0;
begin
 select m.organization_id,m.user_id into a from public.organization_memberships m where m.active and m.role in ('owner','admin') and not exists(select 1 from public.platform_internal_organizations i where i.organization_id=m.organization_id and i.enabled) and not exists(select 1 from public.organization_contracts c where c.organization_id=m.organization_id and c.active and c.valid_until>now()) and not exists(select 1 from public.company_seat_orders c where c.organization_id=m.organization_id or c.free_organization_id=m.organization_id) and not exists(select 1 from public.commercial_pricing_v21_qa_orders q where q.organization_id=m.organization_id) and not exists(select 1 from public.commercial_pricing_v21_qa_customer_bindings q where q.organization_id=m.organization_id) order by m.organization_id,m.user_id limit 1;
 if not found then raise exception 'NO_FIXTURE'; end if;
 if exists(select 1 from pg_proc p where p.oid='codezero_private.pricing_v21_qa_persist_initial(uuid,uuid,text,text,text,text,text,text,integer,integer,bigint,bigint,timestamptz,timestamptz)'::regprocedure and (p.prosecdef or has_function_privilege('anon',p.oid,'EXECUTE') or has_function_privilege('authenticated',p.oid,'EXECUTE') or has_function_privilege('service_role',p.oid,'EXECUTE'))) then raise exception 'UNSAFE_GRANTS';end if;n:=n+1;
 begin
 perform codezero_private.pricing_v21_qa_bind_customer(a.organization_id,a.user_id,c);
 o:=codezero_private.pricing_v21_qa_reserve_order(a.organization_id,a.user_id,k,'360','year',5,'qa-v21-test-only-2026-11-26');
 perform codezero_private.pricing_v21_qa_bind_session(o,a.organization_id,a.user_id,'cs_test_QA'||tag,c,price,5,143040);
 j:=codezero_private.pricing_v21_qa_persist_initial(o,a.organization_id,'evt_QA'||tag,'in_QA'||tag,c,price,'cs_test_QA'||tag,'sub_QA'||tag,5,143040,0,715200,s,e);
 if j->>'outcome'<>'paid_pending_entitlements' or j->>'orderId'<>o::text or j->>'organizationId'<>a.organization_id::text or j->>'invoiceId'<>'in_QA'||tag or j->>'eventId'<>'evt_QA'||tag or (j->>'amountPaidCents')::bigint<>715200 or j->>'grantsEntitlements'<>'false' then raise exception 'RECEIPT_READBACK';end if;n:=n+1;
 j:=codezero_private.pricing_v21_qa_persist_initial(o,a.organization_id,'evt_QA'||tag,'in_QA'||tag,c,price,'cs_test_QA'||tag,'sub_QA'||tag,5,143040,0,715200,s,e);
 if j->>'outcome'<>'duplicate' then raise exception 'REPLAY';end if;n:=n+1;
 j:=codezero_private.pricing_v21_qa_persist_initial(o,a.organization_id,'evt_alt'||tag,'in_QA'||tag,c,price,'cs_test_QA'||tag,'sub_QA'||tag,5,143040,0,715200,s,e);
 if j->>'outcome'<>'duplicate' or j->>'eventId'<>'evt_QA'||tag then raise exception 'REPLAY_INVOICE';end if;n:=n+1;
 begin perform codezero_private.pricing_v21_qa_persist_initial(o,a.organization_id,'evt_QA'||tag,'in_QA'||tag,c,price,'cs_test_QA'||tag,'sub_QA'||tag,5,143040,0,1,s,e);raise exception 'WRONG_AMOUNT';exception when invalid_parameter_value then if sqlerrm<>'QA_AMOUNT_OR_PERIOD_MISMATCH' then raise;end if;end;n:=n+1;
 if (select count(*) from public.commercial_pricing_v21_qa_receipts where order_id=o)<>1 then raise exception 'DUPLICATE';end if;n:=n+1;
 raise exception using errcode='PZ002',message='ROLLBACK';
 exception when sqlstate 'PZ002' then null;end;
 if exists(select 1 from public.commercial_pricing_v21_qa_orders where request_key=k) or exists(select 1 from public.commercial_pricing_v21_qa_receipts where event_id='evt_QA'||tag) then raise exception 'RESIDUAL';end if;n:=n+1;
 if n<>7 then raise exception 'CERT_COUNT %',n;end if;
end $qa$;
select 'CERT_RESULT pass=7 fail=0; fixtures rolled back' as certification;