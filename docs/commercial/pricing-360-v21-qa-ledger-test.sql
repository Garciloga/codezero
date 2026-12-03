-- QA ONLY. Transactional fixture; entire block rolls back its test writes.
-- No Stripe calls, no grants, no contract writes. Run only on garciloga-qa.
do $qa$
declare
 m record; o uuid; k uuid:=gen_random_uuid(); tag text:=replace(gen_random_uuid()::text,'-','');
 sku record; n int:=0; caught boolean; start_at timestamptz:=now()-interval '1 minute'; end_at timestamptz:=now()+interval '1 year';
begin
 select om.organization_id,om.user_id into m from public.organization_memberships om
 where om.active and om.role in ('owner','admin')
 and not exists(select 1 from public.platform_internal_organizations i where i.organization_id=om.organization_id and i.enabled)
 and not exists(select 1 from public.organization_contracts c where c.organization_id=om.organization_id and c.active and c.valid_until>now())
 and not exists(select 1 from public.company_seat_orders s where s.organization_id=om.organization_id or s.free_organization_id=om.organization_id)
 and not exists(select 1 from public.commercial_pricing_v21_qa_orders q where q.organization_id=om.organization_id)
 order by om.organization_id,om.user_id limit 1;
 if not found then raise exception 'NO_QA_FIXTURE_MEMBERSHIP'; end if;
 select * into strict sku from public.commercial_pricing_v21_qa_prices where plan_key='360' and billing_interval='year';
 if sku.unit_amount_cents<>143040 or sku.provider_verified or sku.checkout_enabled then raise exception 'INVALID_QA_SKU'; end if;
 n:=n+1;
 begin
 insert into public.commercial_pricing_v21_qa_orders(organization_id,actor_id,request_key,catalog_version,plan_key,billing_interval,seats,unit_amount_cents,stripe_customer_id,stripe_price_id)
 values(m.organization_id,m.user_id,k,sku.catalog_version,sku.plan_key,sku.billing_interval,5,sku.unit_amount_cents,'cus_QA'||tag,'price_QA'||tag) returning id into o;
 if (select base_amount_cents from public.commercial_pricing_v21_qa_orders where id=o)<>715200 then raise exception 'BASE_MISMATCH'; end if;
 n:=n+1;
 caught:=false;
 begin update public.commercial_pricing_v21_qa_orders set unit_amount_cents=1 where id=o;
 exception when foreign_key_violation then caught:=true; end;
 if not caught then raise exception 'MANIPULATED_ORDER_PRICE_ACCEPTED'; end if; n:=n+1;
 caught:=false;
 begin
 insert into public.commercial_pricing_v21_qa_orders(organization_id,actor_id,request_key,catalog_version,plan_key,billing_interval,seats,unit_amount_cents,stripe_customer_id,stripe_price_id)
 values(m.organization_id,m.user_id,k,sku.catalog_version,sku.plan_key,sku.billing_interval,5,sku.unit_amount_cents,'cus_QA'||tag,'price_QA'||tag);
 exception when unique_violation then caught:=true; end;
 if not caught then raise exception 'DUPLICATE_REQUEST_ACCEPTED'; end if; n:=n+1;
 caught:=false;
 begin
 insert into public.commercial_pricing_v21_qa_orders(organization_id,actor_id,request_key,catalog_version,plan_key,billing_interval,seats,unit_amount_cents,stripe_customer_id,stripe_price_id)
 values(m.organization_id,m.user_id,gen_random_uuid(),sku.catalog_version,sku.plan_key,sku.billing_interval,5,sku.unit_amount_cents,'cus_QA'||tag,'price_QA'||tag);
 exception when unique_violation then caught:=true; end;
 if not caught then raise exception 'DUPLICATE_OPEN_ORDER_ACCEPTED'; end if; n:=n+1;
 caught:=false;
 begin update public.commercial_pricing_v21_qa_orders set stripe_session_id='cs_live_QA'||tag where id=o;
 exception when check_violation then caught:=true; end;
 if not caught then raise exception 'LIVE_SESSION_ACCEPTED'; end if; n:=n+1;
 caught:=false;
 begin update public.commercial_pricing_v21_qa_orders set grants_entitlements=true where id=o;
 exception when check_violation then caught:=true; end;
 if not caught then raise exception 'GRANTS_ACCEPTED'; end if; n:=n+1;
 caught:=false;
 begin update public.commercial_pricing_v21_qa_orders set status='paid_pending_entitlements' where id=o;
 exception when check_violation then caught:=true; end;
 if not caught then raise exception 'UNBOUND_PAID_ORDER_ACCEPTED'; end if; n:=n+1;
 update public.commercial_pricing_v21_qa_orders set status='session_bound',stripe_session_id='cs_test_QA'||tag,stripe_subscription_id='sub_QA'||tag where id=o;
 insert into public.commercial_pricing_v21_qa_receipts(event_id,invoice_id,order_id,organization_id,stripe_customer_id,stripe_price_id,stripe_session_id,stripe_subscription_id,seats,unit_amount_cents,tax_cents,amount_paid_cents,period_start,period_end)
 values('evt_QA'||tag,'in_QA'||tag,o,m.organization_id,'cus_QA'||tag,'price_QA'||tag,'cs_test_QA'||tag,'sub_QA'||tag,5,143040,0,715200,start_at,end_at);
 update public.commercial_pricing_v21_qa_orders set status='paid_pending_entitlements',paid_through=end_at where id=o;
 n:=n+1;
 caught:=false;
 begin
 insert into public.commercial_pricing_v21_qa_receipts(event_id,invoice_id,order_id,organization_id,stripe_customer_id,stripe_price_id,stripe_session_id,stripe_subscription_id,seats,unit_amount_cents,tax_cents,amount_paid_cents,period_start,period_end)
 select 'evt_QAduplicate'||tag,invoice_id,order_id,organization_id,stripe_customer_id,stripe_price_id,stripe_session_id,stripe_subscription_id,seats,unit_amount_cents,tax_cents,amount_paid_cents,period_start,period_end from public.commercial_pricing_v21_qa_receipts where order_id=o;
 exception when unique_violation then caught:=true; end;
 if not caught then raise exception 'DUPLICATE_INVOICE_ACCEPTED'; end if; n:=n+1;
 caught:=false;
 begin update public.commercial_pricing_v21_qa_receipts set amount_paid_cents=1 where order_id=o;
 exception when check_violation then caught:=true; end;
 if not caught then raise exception 'BAD_AMOUNT_ACCEPTED'; end if; n:=n+1;
 caught:=false;
 begin update public.commercial_pricing_v21_qa_receipts set organization_id=gen_random_uuid() where order_id=o;
 exception when foreign_key_violation then caught:=true; end;
 if not caught then raise exception 'CROSS_TENANT_ACCEPTED'; end if; n:=n+1;
 caught:=false;
 begin update public.commercial_pricing_v21_qa_receipts set stripe_price_id='price_wrong' where order_id=o;
 exception when foreign_key_violation then caught:=true; end;
 if not caught then raise exception 'WRONG_PRICE_BINDING_ACCEPTED'; end if; n:=n+1;
 caught:=false;
 begin update public.commercial_pricing_v21_qa_receipts set livemode=true where order_id=o;
 exception when check_violation then caught:=true; end;
 if not caught then raise exception 'LIVE_RECEIPT_ACCEPTED'; end if; n:=n+1;
 if exists(select 1 from public.commercial_pricing_v21_qa_orders where id=o and grants_entitlements) or exists(select 1 from public.commercial_pricing_v21_qa_receipts where order_id=o and grants_entitlements) then raise exception 'UNEXPECTED_ACTIVATION'; end if; n:=n+1;
 raise exception using errcode='PZ001',message='ROLLBACK_QA_FIXTURE';
 exception when sqlstate 'PZ001' then null;
 end;
 if exists(select 1 from public.commercial_pricing_v21_qa_orders where request_key=k) or exists(select 1 from public.commercial_pricing_v21_qa_receipts where event_id='evt_QA'||tag) then raise exception 'FIXTURE_NOT_ROLLED_BACK'; end if; n:=n+1;
 if n<>16 then raise exception 'CERT_COUNT_MISMATCH %',n; end if;
 raise notice 'CERT_RESULT pass=% fail=0',n;
end $qa$;
select 'CERT_RESULT pass=16 fail=0; fixtures rolled back' as certification;
