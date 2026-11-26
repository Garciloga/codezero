-- QA ONLY. Six complete synthetic SQL circuits; no external provider writes. Roll back each case.
do $qa$
declare a record; b record; o uuid; k uuid; tag text; cust text; s timestamptz:=now()-interval '1 minute'; e timestamptz; r text; v jsonb; n int:=0; expected_modules int; actual_modules int;
begin
 select m.organization_id,m.user_id into a from public.organization_memberships m where m.active and m.member_kind='employee' and m.role in ('owner','admin') and not exists(select 1 from public.platform_internal_organizations i where i.organization_id=m.organization_id and i.enabled) and not exists(select 1 from public.organization_contracts c where c.organization_id=m.organization_id and c.active and c.valid_until>now()) and not exists(select 1 from public.company_seat_orders c where c.organization_id=m.organization_id or c.free_organization_id=m.organization_id) and not exists(select 1 from public.commercial_pricing_v21_qa_orders q where q.organization_id=m.organization_id) and not exists(select 1 from public.commercial_pricing_v21_qa_customer_bindings q where q.organization_id=m.organization_id) order by m.organization_id,m.user_id limit 1;
 if not found then raise exception 'NO_ELIGIBLE_FIXTURE'; end if;
 if exists(select 1 from pg_proc p where p.oid='codezero_private.pricing_v21_qa_reconcile_consented_initial(uuid,uuid,text,text,text,text,text,text,integer,integer,bigint,bigint,timestamptz,timestamptz)'::regprocedure and (p.prosecdef or has_function_privilege('anon',p.oid,'EXECUTE') or has_function_privilege('authenticated',p.oid,'EXECUTE') or has_function_privilege('service_role',p.oid,'EXECUTE'))) then raise exception 'UNSAFE_GRANTS'; end if; n:=n+1;
 for b in select * from public.commercial_pricing_v21_qa_provider_bindings order by plan_key,billing_interval loop
 k:=gen_random_uuid();tag:=replace(gen_random_uuid()::text,'-','');cust:='cus_QA'||tag;e:=s+case b.billing_interval when 'month' then interval '1 month' else interval '1 year' end;
 expected_modules:=case b.plan_key when 'essential' then 5 when 'professional' then 12 else 18 end;
 begin
 r:=codezero_private.pricing_v21_qa_bind_customer(a.organization_id,a.user_id,cust);if r<>'bound' then raise exception 'CUSTOMER'; end if;n:=n+1;
 o:=codezero_private.pricing_v21_qa_reserve_order(a.organization_id,a.user_id,k,b.plan_key,b.billing_interval,5,'qa-v21-test-only-2026-11-26');
 if not exists(select 1 from public.commercial_pricing_v21_qa_orders q where q.id=o and q.status='reserved' and q.stripe_price_id=b.stripe_price_id and q.base_amount_cents=5::bigint*b.unit_amount_cents and not q.grants_entitlements) then raise exception 'RESERVATION'; end if;n:=n+1;
 r:=codezero_private.pricing_v21_qa_bind_session(o,a.organization_id,a.user_id,'cs_test_QA'||tag,cust,b.stripe_price_id,5,b.unit_amount_cents);if r<>'session_bound' then raise exception 'SESSION'; end if;n:=n+1;
 begin perform codezero_private.pricing_v21_qa_seat_candidate(o,a.organization_id,a.user_id,a.user_id,'assign');raise exception 'UNPAID_SEAT';exception when invalid_parameter_value then if sqlerrm<>'QA_PAID_RECEIPT_REQUIRED' then raise;end if;end;n:=n+1;
 begin delete from public.commercial_pricing_v21_qa_order_consents where order_id=o;
 begin perform codezero_private.pricing_v21_qa_reconcile_consented_initial(o,a.organization_id,'evt_QA'||tag,'in_QA'||tag,cust,b.stripe_price_id,'cs_test_QA'||tag,'sub_QA'||tag,5,b.unit_amount_cents,0,5::bigint*b.unit_amount_cents,s,e);raise exception 'MISSING_CONSENT_ACCEPTED';exception when invalid_parameter_value then if sqlerrm<>'QA_CONSENT_REQUIRED' then raise;end if;end;
 raise exception using errcode='PZ003',message='RESTORE_CONSENT';exception when sqlstate 'PZ003' then null;end;n:=n+1;
 r:=codezero_private.pricing_v21_qa_reconcile_consented_initial(o,a.organization_id,'evt_QA'||tag,'in_QA'||tag,cust,b.stripe_price_id,'cs_test_QA'||tag,'sub_QA'||tag,5,b.unit_amount_cents,0,5::bigint*b.unit_amount_cents,s,e);if r<>'paid_pending_entitlements' then raise exception 'RECONCILIATION';end if;n:=n+1;
 r:=codezero_private.pricing_v21_qa_reconcile_consented_initial(o,a.organization_id,'evt_QA'||tag,'in_QA'||tag,cust,b.stripe_price_id,'cs_test_QA'||tag,'sub_QA'||tag,5,b.unit_amount_cents,0,5::bigint*b.unit_amount_cents,s,e);if r<>'duplicate' then raise exception 'REPLAY';end if;n:=n+1;
 v:=codezero_private.pricing_v21_qa_module_preview(o,a.organization_id,a.user_id,'time_tracking');if v->>'reason'<>'seat_required' or v->>'effective_access'<>'false' then raise exception 'UNASSIGNED_ACCESS';end if;n:=n+1;
 r:=codezero_private.pricing_v21_qa_seat_candidate(o,a.organization_id,a.user_id,a.user_id,'assign');if r<>'assigned_candidate' then raise exception 'SEAT';end if;n:=n+1;
 select count(*) into actual_modules from public.commercial_pricing_v21_qa_module_targets t where t.plan_key=b.plan_key and t.catalog_version=b.catalog_version and codezero_private.pricing_v21_qa_module_preview(o,a.organization_id,a.user_id,t.module_key)->>'candidate'='true' and codezero_private.pricing_v21_qa_module_preview(o,a.organization_id,a.user_id,t.module_key)->>'effective_access'='false';
 if actual_modules<>expected_modules then raise exception 'MODULE_COUNT % %',actual_modules,expected_modules;end if;n:=n+1;
 v:=codezero_private.pricing_v21_qa_module_preview(o,a.organization_id,a.user_id,'screening');if v->>'reason'<>'module_not_in_plan' or v->>'effective_access'<>'false' then raise exception 'EXCLUDED_MODULE';end if;n:=n+1;
 v:=codezero_private.pricing_v21_qa_module_preview(o,a.organization_id,gen_random_uuid(),'time_tracking');if v->>'reason'<>'membership_required' or v->>'effective_access'<>'false' then raise exception 'OUTSIDER';end if;n:=n+1;
 r:=codezero_private.pricing_v21_qa_seat_candidate(o,a.organization_id,a.user_id,a.user_id,'release');if r<>'released_candidate' then raise exception 'RELEASE';end if;
 v:=codezero_private.pricing_v21_qa_module_preview(o,a.organization_id,a.user_id,'time_tracking');if v->>'reason'<>'seat_required' or v->>'effective_access'<>'false' then raise exception 'RELEASE_ACCESS';end if;n:=n+1;
 if (select count(*) from public.commercial_pricing_v21_qa_receipts where order_id=o)<>1 or exists(select 1 from public.commercial_pricing_v21_qa_receipts where order_id=o and grants_entitlements) or exists(select 1 from public.commercial_pricing_v21_qa_orders where id=o and grants_entitlements) then raise exception 'DUPLICATE_OR_GRANT';end if;n:=n+1;
 raise exception using errcode='PZ002',message='ROLLBACK_FIXTURE';
 exception when sqlstate 'PZ002' then null;end;
 if exists(select 1 from public.commercial_pricing_v21_qa_orders where request_key=k) or exists(select 1 from public.commercial_pricing_v21_qa_order_consents where order_id=o) or exists(select 1 from public.commercial_pricing_v21_qa_customer_bindings where stripe_customer_id=cust) or exists(select 1 from public.commercial_pricing_v21_qa_receipts where event_id='evt_QA'||tag) then raise exception 'FIXTURE_PERSISTED';end if;n:=n+1;
 end loop;
 if n<>91 then raise exception 'CERT_COUNT %',n;end if;
end $qa$;
select 'CERT_RESULT pass=91 fail=0; six SKU circuits, fixtures rolled back' as certification;