-- QA-ONLY finance reconciliation scenario suite; run against QA, never production.
-- All synthetic enterprise LIVE-shaped receipts, invoices, charges and refunds are
-- inserted into a PL/pgSQL subtransaction and rolled back unconditionally.
-- No Stripe API calls, no payments, no durable artifacts or entitlements.
do $qa$
declare
 v_owner uuid;v_org uuid;v_other_org uuid;v_acc uuid:=gen_random_uuid();
 v_other_acc uuid:=gen_random_uuid();
 v_order uuid:=gen_random_uuid();v_seed text:=replace(gen_random_uuid()::text,'-','');
 v_invoice text;v_customer text;v_charge text;v_receipt jsonb;
 v_expected text;
begin
 v_invoice:='in_QAFin'||v_seed;
 v_customer:='cus_QAFin'||v_seed;
 v_charge:='ch_QAFin'||v_seed;
 select p.id into v_owner from public.profiles p
 where p.role='owner' and p.status='active' and codezero_private.is_platform_staff(p.id)
 order by p.id limit 1;
 select o.id into v_org from public.organizations o
 join public.organization_memberships m on m.organization_id=o.id and m.active=true
 where o.active=true order by o.id limit 1;
 select o.id into v_other_org from public.organizations o
 join public.organization_memberships m on m.organization_id=o.id and m.active=true
 where o.active=true and o.id<>v_org order by o.id limit 1;
 if v_owner is null or v_org is null or v_other_org is null
 then raise exception 'QA_FINANCE_OWNER_OR_TWO_ORGS_MISSING'; end if;
 begin
  insert into public.crm_accounts(id,name,source,stage,organization_id,owner_id,closed_at)
  values(v_acc,'QA Payment reconciliation rollback '||v_acc::text,'web','won',v_org,v_owner,now()-interval '60 days');
  insert into public.crm_accounts(id,name,source,stage,organization_id,owner_id,closed_at)
  values(v_other_acc,'QA Payment other tenant rollback '||v_other_acc::text,
   'web','won',v_other_org,v_owner,now()-interval '60 days');

  v_receipt:=public.crm_customer_payment_reconciliation(v_acc);
  if v_receipt->>'status'<>'no_live_receipt' then
   raise exception 'QA_FINANCE_EXPECTED_NO_RECEIPT'; end if;

  insert into public.enterprise_live_order_intents(
    id,organization_id,requester_id,request_key,sku_key,price_id,
    quantity,annual_unit_amount_cents,expected_subtotal_cents,currency,status,billing_interval
  )values(
    v_order,v_org,v_owner,gen_random_uuid(),
    'gc_enterprise_modular_v1_core_year','price_QAFin'||v_seed,
    5,5000,25000,'mxn','paid','year'
  );

  insert into public.enterprise_live_payment_receipts(
    stripe_invoice_id,stripe_event_id,organization_id,order_id,
    stripe_subscription_id,stripe_customer_id,stripe_price_id,
    quantity,unit_amount_cents,invoice_subtotal_cents,invoice_total_cents,
    amount_paid_cents,currency,livemode,paid_period_end,entitlements_granted,billing_interval
  ) values(
    v_invoice,'evt_QAFin'||v_seed,v_org,v_order,'sub_QAFin'||v_seed,
    v_customer,'price_QAFin'||v_seed,
    5,5000,25000,25000,25000,'mxn',true,now()+interval '365 days',false,'year'
  );
  v_receipt:=public.crm_customer_payment_reconciliation(v_acc);
  if v_receipt->>'status'<>'missing_finance_snapshot'
     or (v_receipt->>'entitlements_granted')::boolean is distinct from false
  then raise exception 'QA_FINANCE_MISSING_SNAPSHOT_FAILED'; end if;
  -- The same Live receipt must not appear for a different organization's account.
  if (public.crm_customer_payment_reconciliation(v_other_acc)->>'status')
    is distinct from 'no_live_receipt'
  then raise exception 'QA_CROSS_ORGANIZATION_INVOICE_LEAK'; end if;

  insert into public.stripe_invoice_finance_snapshots(
    invoice_id,customer_id,currency,base_cents,tax_cents,total_cents,paid_cents,
    needs_tax_review,needs_payment_review,reconciliation_status
  ) values(v_invoice,'cus_WRONG'||v_seed,'mxn',25000,0,25000,25000,false,false,'verified');
  v_receipt:=public.crm_customer_payment_reconciliation(v_acc);
  if v_receipt->>'status'<>'finance_needs_review'
  then raise exception 'QA_FINANCE_MISMATCHED_CUSTOMER_WAS_ACCEPTED'; end if;

  update public.stripe_invoice_finance_snapshots
    set customer_id=v_customer,paid_cents=24000 where invoice_id=v_invoice;
  v_receipt:=public.crm_customer_payment_reconciliation(v_acc);
  if v_receipt->>'status'<>'finance_needs_review'
  then raise exception 'QA_FINANCE_MISMATCHED_PAYMENT_WAS_ACCEPTED'; end if;

  update public.stripe_invoice_finance_snapshots
   set paid_cents=25000 where invoice_id=v_invoice;
  v_receipt:=public.crm_customer_payment_reconciliation(v_acc);
  if v_receipt->>'status'<>'finance_matched_refund_unchecked'
  then raise exception 'QA_FINANCE_MISSING_CHARGE_PROOF_WAS_ACCEPTED'; end if;

  insert into public.stripe_invoice_charge_links(
   invoice_payment_id,invoice_id,payment_intent_id,charge_id,allocated_cents
  ) values(
   'inpay_QAFin'||v_seed,v_invoice,'pi_QAFin'||v_seed,v_charge,24000
  );
  v_receipt:=public.crm_customer_payment_reconciliation(v_acc);
  if v_receipt->>'status'<>'charge_allocation_needs_review'
  then raise exception 'QA_FINANCE_WRONG_CHARGE_ALLOCATION_WAS_ACCEPTED'; end if;

  update public.stripe_invoice_charge_links
   set allocated_cents=25000 where charge_id=v_charge;
  v_receipt:=public.crm_customer_payment_reconciliation(v_acc);
  if v_receipt->>'status'<>'finance_matched_no_refund_observed'
  then raise exception 'QA_FINANCE_MATCHED_PROOF_FAILED'; end if;

  insert into public.stripe_refund_charge_links(refund_id,charge_id,amount_cents)
   values('re_QAFinA'||v_seed,v_charge,3000);
  v_receipt:=public.crm_customer_payment_reconciliation(v_acc);
  if v_receipt->>'status'<>'linked_refund_observed'
    or (v_receipt->>'observed_charge_refund_cents')::bigint<>3000
    or (v_receipt->>'allocated_charge_cents')::bigint<>25000
  then raise exception 'QA_FINANCE_LINKED_REFUND_WAS_HIDDEN'; end if;

  insert into public.stripe_refund_charge_links(refund_id,charge_id,amount_cents)
   values('re_QAFinB'||v_seed,v_charge,24000);
  v_receipt:=public.crm_customer_payment_reconciliation(v_acc);
  if v_receipt->>'status'<>'refund_allocation_needs_review'
    or (v_receipt->>'refund_exceeds_allocation')::boolean is distinct from true
    or (v_receipt->>'allocated_charge_cents')::bigint<>25000
    or (v_receipt->>'observed_charge_refund_cents')::bigint<>27000
  then raise exception 'QA_FINANCE_EXCESS_REFUND_NOT_FLAGGED'; end if;

  raise exception 'QA_PAYMENT_SCENARIOS_ROLLBACK';
 exception when raise_exception then
  if sqlerrm<>'QA_PAYMENT_SCENARIOS_ROLLBACK' then raise; end if;
 end;
end $qa$;
