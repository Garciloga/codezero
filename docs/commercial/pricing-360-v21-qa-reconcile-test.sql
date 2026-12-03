-- QA ONLY: garciloga-qa (lfbviwinvgcydgcpfezp). No external calls; rollback fixtures.
do $qa$
declare
 m record; o uuid; k uuid:=gen_random_uuid(); tag text:=replace(gen_random_uuid()::text,'-','');
 s timestamptz:=now()-interval '1 day'; e timestamptz:=now()+interval '1 year'; result text; n int:=0;
begin
 select om.organization_id,om.user_id into m from public.organization_memberships om
 where om.active and om.role in ('owner','admin')
 and not exists(select 1 from public.platform_internal_organizations i where i.organization_id=om.organization_id and i.enabled)
 and not exists(select 1 from public.organization_contracts c where c.organization_id=om.organization_id and c.active and c.valid_until>now())
 and not exists(select 1 from public.company_seat_orders c where c.organization_id=om.organization_id or c.free_organization_id=om.organization_id)
 and not exists(select 1 from public.commercial_pricing_v21_qa_orders q where q.organization_id=om.organization_id)
 order by om.organization_id,om.user_id limit 1;
 if not found then raise exception 'NO_QA_FIXTURE_MEMBERSHIP'; end if;
 if exists(select 1 from pg_proc p where p.oid='codezero_private.pricing_v21_reconcile_qa(uuid,uuid,text,text,text,text,text,text,integer,integer,bigint,bigint,timestamptz,timestamptz)'::regprocedure and
 (p.prosecdef or has_function_privilege('anon',p.oid,'EXECUTE') or has_function_privilege('authenticated',p.oid,'EXECUTE') or has_function_privilege('service_role',p.oid,'EXECUTE')))
 then raise exception 'UNSAFE_FUNCTION_GRANTS'; end if; n:=n+1;
 begin
 insert into public.commercial_pricing_v21_qa_orders(organization_id,actor_id,request_key,catalog_version,plan_key,billing_interval,seats,unit_amount_cents,stripe_customer_id,stripe_price_id,stripe_session_id,status)
 values(m.organization_id,m.user_id,k,'2026-11-26-v2.1','360','year',5,143040,'cus_QA'||tag,'price_QA'||tag,'cs_test_QA'||tag,'session_bound') returning id into o;
 result:=codezero_private.pricing_v21_reconcile_qa(o,m.organization_id,'evt_QA'||tag,'in_QA'||tag,'cus_QA'||tag,'price_QA'||tag,'cs_test_QA'||tag,'sub_QA'||tag,5,143040,0,715200,s,e);
 if result<>'paid_pending_entitlements' then raise exception 'PAID_STATUS'; end if; n:=n+1;
 if (select count(*) from public.commercial_pricing_v21_qa_receipts where order_id=o)<>1 or not exists(select 1 from public.commercial_pricing_v21_qa_orders where id=o and paid_through=e and status='paid_pending_entitlements' and not grants_entitlements) then raise exception 'ATOMIC_WRITE_FAILED'; end if; n:=n+1;
 result:=codezero_private.pricing_v21_reconcile_qa(o,m.organization_id,'evt_QA'||tag,'in_QA'||tag,'cus_QA'||tag,'price_QA'||tag,'cs_test_QA'||tag,'sub_QA'||tag,5,143040,0,715200,s,e);
 if result<>'duplicate' then raise exception 'REPLAY_FAILED'; end if; n:=n+1;
 result:=codezero_private.pricing_v21_reconcile_qa(o,m.organization_id,'evt_other'||tag,'in_QA'||tag,'cus_QA'||tag,'price_QA'||tag,'cs_test_QA'||tag,'sub_QA'||tag,5,143040,0,715200,s,e);
 if result<>'duplicate' then raise exception 'INVOICE_DEDUP_FAILED'; end if; n:=n+1;
 begin
 perform codezero_private.pricing_v21_reconcile_qa(o,m.organization_id,'evt_QA'||tag,'in_other'||tag,'cus_QA'||tag,'price_QA'||tag,'cs_test_QA'||tag,'sub_QA'||tag,5,143040,0,715200,s,e);
 raise exception 'EVENT_CONFLICT_ACCEPTED';
 exception when invalid_parameter_value then if sqlerrm<>'QA_RECEIPT_CONFLICT' then raise; end if; end; n:=n+1;
 begin
 perform codezero_private.pricing_v21_reconcile_qa(o,gen_random_uuid(),'evt_other'||tag,'in_other'||tag,'cus_QA'||tag,'price_QA'||tag,'cs_test_QA'||tag,'sub_QA'||tag,5,143040,0,715200,s,e);
 raise exception 'CROSS_TENANT_ACCEPTED';
 exception when invalid_parameter_value then if sqlerrm<>'QA_ORDER_MISMATCH' then raise; end if; end; n:=n+1;
 begin
 perform codezero_private.pricing_v21_reconcile_qa(o,m.organization_id,'evt_other'||tag,'in_other'||tag,'cus_QA'||tag,'price_QA'||tag,'cs_test_QA'||tag,'sub_QA'||tag,5,143040,0,1,s,e);
 raise exception 'WRONG_AMOUNT_ACCEPTED';
 exception when invalid_parameter_value then if sqlerrm<>'QA_AMOUNT_OR_PERIOD_MISMATCH' then raise; end if; end; n:=n+1;
 result:=codezero_private.pricing_v21_reconcile_qa(o,m.organization_id,'evt_stale'||tag,'in_stale'||tag,'cus_QA'||tag,'price_QA'||tag,'cs_test_QA'||tag,'sub_QA'||tag,5,143040,0,715200,s-interval '1 year',s);
 if result<>'stale_period' then raise exception 'STALE_ACCEPTED'; end if; n:=n+1;
 begin
 perform codezero_private.pricing_v21_reconcile_qa(o,m.organization_id,'evt_overlap'||tag,'in_overlap'||tag,'cus_QA'||tag,'price_QA'||tag,'cs_test_QA'||tag,'sub_QA'||tag,5,143040,0,715200,s,e+interval '1 month');
 raise exception 'OVERLAP_ACCEPTED';
 exception when invalid_parameter_value then if sqlerrm<>'QA_PERIOD_NOT_CURRENT_OR_OVERLAP' then raise; end if; end; n:=n+1;
 if (select count(*) from public.commercial_pricing_v21_qa_receipts where order_id=o)<>1 or exists(select 1 from public.commercial_pricing_v21_qa_receipts where order_id=o and grants_entitlements) then raise exception 'DUPLICATE_OR_GRANT'; end if; n:=n+1;
 raise exception using errcode='PZ002',message='ROLLBACK_QA_FIXTURE';
 exception when sqlstate 'PZ002' then null; end;
 if exists(select 1 from public.commercial_pricing_v21_qa_orders where request_key=k) or exists(select 1 from public.commercial_pricing_v21_qa_receipts where event_id='evt_QA'||tag) then raise exception 'FIXTURE_NOT_ROLLED_BACK'; end if; n:=n+1;
 if n<>12 then raise exception 'CERT_COUNT_MISMATCH %',n; end if;
end $qa$;
select 'CERT_RESULT pass=12 fail=0; fixtures rolled back' as certification;
