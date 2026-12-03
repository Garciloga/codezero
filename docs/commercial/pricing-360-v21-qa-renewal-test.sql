-- QA ONLY: garciloga-qa. Simulated historic receipt, real database renewal, rollback all.
do $qa$
declare m record; o uuid; tag text:=replace(gen_random_uuid()::text,'-',''); n int:=0;
 s timestamptz:=now()-interval '1 month'-interval '1 day'; b timestamptz:=now()-interval '1 day'; e timestamptz:=now()+interval '1 month'-interval '1 day'; r text;
begin
 select a.organization_id,a.user_id into m from public.organization_memberships a
 where a.active and a.role in ('owner','admin')
 and not exists(select 1 from public.platform_internal_organizations i where i.organization_id=a.organization_id and i.enabled)
 and not exists(select 1 from public.organization_contracts c where c.organization_id=a.organization_id and c.active and c.valid_until>now())
 and not exists(select 1 from public.company_seat_orders c where c.organization_id=a.organization_id or c.free_organization_id=a.organization_id)
 and not exists(select 1 from public.commercial_pricing_v21_qa_orders q where q.organization_id=a.organization_id)
 order by a.organization_id limit 1;
 if not found then raise exception 'NO_QA_FIXTURE'; end if;
 begin
 insert into public.commercial_pricing_v21_qa_orders(organization_id,actor_id,request_key,catalog_version,plan_key,billing_interval,seats,unit_amount_cents,stripe_customer_id,stripe_price_id,stripe_session_id,stripe_subscription_id,status,paid_through)
 values(m.organization_id,m.user_id,gen_random_uuid(),'2026-11-26-v2.1','essential','month',5,5900,'cus_QA'||tag,'price_QA'||tag,'cs_test_QA'||tag,'sub_QA'||tag,'paid_pending_entitlements',b) returning id into o;
 insert into public.commercial_pricing_v21_qa_receipts(event_id,invoice_id,order_id,organization_id,stripe_customer_id,stripe_price_id,stripe_session_id,stripe_subscription_id,seats,unit_amount_cents,tax_cents,amount_paid_cents,period_start,period_end)
 values('evt_old'||tag,'in_old'||tag,o,m.organization_id,'cus_QA'||tag,'price_QA'||tag,'cs_test_QA'||tag,'sub_QA'||tag,5,5900,0,29500,s,b);
 r:=codezero_private.pricing_v21_qa_seat_candidate(o,m.organization_id,m.user_id,m.user_id,'release');
 if r<>'already_released' then raise exception 'RELEASE_MISMATCH'; end if; n:=n+1;
 begin
 perform codezero_private.pricing_v21_qa_seat_candidate(o,m.organization_id,m.user_id,m.user_id,'assign'); raise exception 'EXPIRED_SEAT_ALLOWED';
 exception when invalid_parameter_value then if sqlerrm<>'QA_PAID_RECEIPT_REQUIRED' then raise; end if; end; n:=n+1;
 r:=codezero_private.pricing_v21_reconcile_qa(o,m.organization_id,'evt_renew'||tag,'in_renew'||tag,'cus_QA'||tag,'price_QA'||tag,'cs_test_QA'||tag,'sub_QA'||tag,5,5900,0,29500,b,e);
 if r<>'paid_pending_entitlements' then raise exception 'RENEW_FAILED'; end if; n:=n+1;
 if not exists(select 1 from public.commercial_pricing_v21_qa_orders where id=o and paid_through=e and seats=5 and unit_amount_cents=5900 and not grants_entitlements) or (select count(*) from public.commercial_pricing_v21_qa_receipts where order_id=o)<>2 then raise exception 'RENEW_SNAPSHOT_MISMATCH'; end if; n:=n+1;
 if not exists(select 1 from public.commercial_pricing_v21_qa_receipts where order_id=o and invoice_id='in_old'||tag and period_end=b and amount_paid_cents=29500) then raise exception 'HISTORY_CHANGED'; end if; n:=n+1;
 r:=codezero_private.pricing_v21_reconcile_qa(o,m.organization_id,'evt_renew2'||tag,'in_renew'||tag,'cus_QA'||tag,'price_QA'||tag,'cs_test_QA'||tag,'sub_QA'||tag,5,5900,0,29500,b,e);
 if r<>'duplicate' then raise exception 'RENEW_REPLAY_FAILED'; end if; n:=n+1;
 begin
 perform codezero_private.pricing_v21_reconcile_qa(o,m.organization_id,'evt_bad'||tag,'in_bad'||tag,'cus_QA'||tag,'price_QA'||tag,'cs_test_QA'||tag,'sub_other'||tag,5,5900,0,29500,b,e);
 raise exception 'WRONG_SUBSCRIPTION_ACCEPTED';
 exception when invalid_parameter_value then if sqlerrm<>'QA_BINDING_MISMATCH' then raise; end if; end; n:=n+1;
 if (select count(*) from public.commercial_pricing_v21_qa_receipts where order_id=o)<>2 then raise exception 'DUPLICATE_RECEIPT'; end if; n:=n+1;
 raise exception using errcode='PZ005',message='ROLLBACK_QA_FIXTURE';
 exception when sqlstate 'PZ005' then null; end;
 if exists(select 1 from public.commercial_pricing_v21_qa_orders where id=o) or exists(select 1 from public.commercial_pricing_v21_qa_receipts where order_id=o) then raise exception 'ROLLBACK_FAILED'; end if; n:=n+1;
 if n<>9 then raise exception 'CERT_COUNT_MISMATCH %',n; end if;
end $qa$;
select 'CERT_RESULT pass=9 fail=0; fixtures rolled back' as certification;
