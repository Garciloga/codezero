import test from 'node:test';import assert from 'node:assert/strict';import {validateProviderPayment} from '../lib/commercial/pricing-360-v21-provider-payment.mjs';import {requireLiveInitialOrder,liveInitialBoundary,ownsV21Metadata,processSignedV21Initial} from '../lib/commercial/pricing-360-v21-live-initial.mjs';
// Synthetic live-shaped fixture; no actual Live payment.
const baseline={"event":{"id":"evt_1UfyQY2M1CexOW4yG5GBLDLs","type":"invoice.paid","livemode":false,"data":{"object":{"id":"in_1UfyQW2M1CexOW4yk42LOJp6"}}},"invoice":{"id":"in_1UfyQW2M1CexOW4yk42LOJp6","livemode":false,"status":"paid","amount_remaining":0,"collection_method":"charge_automatically","billing_reason":"subscription_create","customer":"cus_VhN9eAp8XhKRy9","parent":{"quote_details":null,"subscription_details":{"metadata":{"catalog_version":"2026-11-26-v2.1","no_entitlements":"true","plan_key":"360","qa_case":"gc-v21-smoke-20261126-001","scope":"gc_v21_isolated_checkout_smoke"},"subscription":"sub_1UfyQX2M1CexOW4y5XCk9br1"},"type":"subscription_details"},"currency":"mxn","subtotal":715200,"amount_paid":715200,"discounts":[],"total_discount_amounts":[],"total_pretax_credit_amounts":[],"starting_balance":0,"ending_balance":0,"amount_overpaid":0,"pre_payment_credit_notes_amount":0,"post_payment_credit_notes_amount":0,"amount_shipping":0,"total_taxes":[{"amount":0,"tax_behavior":"exclusive","tax_rate_details":{"tax_rate":"txr_1UR11X2M1CexOW4ytpTjLaCe"},"taxability_reason":"not_collecting","taxable_amount":0,"type":"tax_rate_details"}],"total":715200,"amount_due":715200,"automatic_tax":{"disabled_reason":null,"enabled":true,"liability":{"type":"self"},"provider":"stripe","status":"complete"},"lines":{"has_more":false,"data":[{"quantity":5,"pricing":{"price_details":{"price":"price_1UfyKq2M1CexOW4yxrm7K9KL","product":"prod_GCV21360"},"type":"price_details","unit_amount_decimal":"143040"},"amount":715200,"period":{"end":1827219191,"start":1795683191},"parent":{"invoice_item_details":null,"subscription_item_details":{"invoice_item":null,"proration":false,"proration_details":{"credited_items":null},"subscription":"sub_1UfyQX2M1CexOW4y5XCk9br1","subscription_item":"si_VhNAaea65dcIJe"},"type":"subscription_item_details"},"currency":"mxn","discounts":[],"discount_amounts":[]}]}},"subscription":{"id":"sub_1UfyQX2M1CexOW4y5XCk9br1","livemode":false,"status":"active","customer":"cus_VhN9eAp8XhKRy9","latest_invoice":"in_1UfyQW2M1CexOW4yk42LOJp6","metadata":{"catalog_version":"2026-11-26-v2.1","no_entitlements":"true","plan_key":"360","qa_case":"gc-v21-smoke-20261126-001","scope":"gc_v21_isolated_checkout_smoke"},"items":{"has_more":false,"data":[{"quantity":5,"current_period_start":1795683191,"current_period_end":1827219191,"price":{"id":"price_1UfyKq2M1CexOW4yxrm7K9KL","object":"price","active":true,"billing_scheme":"per_unit","created":1795682840,"currency":"mxn","custom_unit_amount":null,"livemode":false,"lookup_key":"gc_360_v2_1_360_mxn_year","metadata":{"catalog_version":"2026-11-26-v2.1","plan_key":"360","scope":"garciloga_pricing_v2_1_test"},"nickname":"Garciloga 360 v2.1 anual — TEST","product":"prod_GCV21360","recurring":{"interval":"year","interval_count":1,"meter":null,"trial_period_days":null,"usage_type":"licensed"},"tax_behavior":"exclusive","tiers_mode":null,"transform_quantity":null,"type":"recurring","unit_amount":143040,"unit_amount_decimal":"143040"}}]}},"session":{"id":"cs_test_a0cAQQaWeAGZhBsQ8wCqa7FuNfKbhK6if1UyNXvM2xAjlnQk5wc9rVHpvy","livemode":false,"status":"complete","payment_status":"paid","mode":"subscription","invoice":"in_1UfyQW2M1CexOW4yk42LOJp6","subscription":"sub_1UfyQX2M1CexOW4y5XCk9br1","customer":"cus_VhN9eAp8XhKRy9","currency":"mxn","amount_subtotal":715200,"amount_total":715200,"total_details":{"amount_discount":0,"amount_shipping":0,"amount_tax":0},"discounts":[],"metadata":{"catalog_version":"2026-11-26-v2.1","no_entitlements":"true","plan_key":"360","qa_case":"gc-v21-smoke-20261126-001","scope":"gc_v21_isolated_checkout_smoke"},"client_reference_id":"gc-v21-smoke-20261126-001"},"sessionLines":{"has_more":false,"data":[{"quantity":5,"price":{"id":"price_1UfyKq2M1CexOW4yxrm7K9KL","object":"price","active":true,"billing_scheme":"per_unit","created":1795682840,"currency":"mxn","custom_unit_amount":null,"livemode":false,"lookup_key":"gc_360_v2_1_360_mxn_year","metadata":{"catalog_version":"2026-11-26-v2.1","plan_key":"360","scope":"garciloga_pricing_v2_1_test"},"nickname":"Garciloga 360 v2.1 anual — TEST","product":"prod_GCV21360","recurring":{"interval":"year","interval_count":1,"meter":null,"trial_period_days":null,"usage_type":"licensed"},"tax_behavior":"exclusive","tiers_mode":null,"transform_quantity":null,"type":"recurring","unit_amount":143040,"unit_amount_decimal":"143040"},"currency":"mxn","amount_subtotal":715200}]},"payments":{"has_more":false,"data":[{"livemode":false,"status":"paid","invoice":"in_1UfyQW2M1CexOW4yk42LOJp6","payment":{"payment_intent":"pi_3UfyOt2M1CexOW4y11dW4kIX","type":"payment_intent"},"currency":"mxn","amount_paid":715200,"amount_requested":715200}]},"intent":{"id":"pi_3UfyOt2M1CexOW4y11dW4kIX","livemode":false,"status":"succeeded","latest_charge":"ch_3UfyOt2M1CexOW4y1xjzqsv1","customer":"cus_VhN9eAp8XhKRy9","currency":"mxn","amount":715200,"amount_received":715200},"charge":{"id":"ch_3UfyOt2M1CexOW4y1xjzqsv1","livemode":false,"status":"succeeded","payment_intent":"pi_3UfyOt2M1CexOW4y11dW4kIX","customer":"cus_VhN9eAp8XhKRy9","paid":true,"captured":true,"refunded":false,"disputed":false,"amount_refunded":0,"currency":"mxn","amount":715200,"amount_captured":715200}};
const org='00000000-0000-4000-8000-000000000001',id='00000000-0000-4000-8000-000000000002',sku='price_1Ufzek2M1CexOW4y9sfGdow1',meta={scope:'garciloga_pricing_v2_1_live',catalog_version:'2026-11-26-v2.1',order_id:id,organization_id:org,plan_key:'360'};
function bundle(){const s=JSON.parse(JSON.stringify(baseline));for(const x of [s.event,s.invoice,s.subscription,s.session,s.intent,s.charge,s.payments.data[0]])x.livemode=true;s.event.created=1795683193;s.event.data.object.billing_reason='subscription_create';s.event.data.object.parent=s.invoice.parent;s.session.id='cs_live_fixture';s.session.client_reference_id=id;s.session.metadata=meta;s.subscription.metadata=meta;s.invoice.parent.subscription_details.metadata=meta;for(const price of [s.subscription.items.data[0].price,s.sessionLines.data[0].price]){price.id=sku;price.livemode=true;price.metadata=meta} s.invoice.lines.data[0].pricing.price_details.price=sku;s.invoice.total_taxes[0].taxability_reason='standard_rated';s.invoice.total_taxes[0].amount=114432;const total=829632;s.invoice.total=s.invoice.amount_due=s.invoice.amount_paid=s.session.amount_total=s.payments.data[0].amount_paid=s.payments.data[0].amount_requested=s.intent.amount=s.intent.amount_received=s.charge.amount=s.charge.amount_captured=total;s.session.total_details.amount_tax=114432;return s}
const order={id,organizationId:org,plan:'360',interval:'year',seats:5,unitAmountCents:143040,priceId:sku,productId:'prod_GCV21360',customerId:baseline.invoice.customer,sessionId:'cs_live_fixture',subscriptionId:null,status:'session_bound',livemode:true,catalogVersion:meta.catalog_version};
const env={VERCEL_ENV:'production',CODEZERO_ENVIRONMENT:'production',NEXT_PUBLIC_SUPABASE_URL:'https://kwfzhpapvpdatdfwhouf.supabase.co',GARCILOGA_PRICING_V21_LIVE_WEBHOOK:'1',STRIPE_SECRET_KEY:'rk_live_fixture'};
test('canonical live initial payment',()=>{const r=requireLiveInitialOrder(bundle(),order);assert.equal(r.amountPaidCents,829632);assert.equal(r.taxCents,114432);assert.equal(r.livemode,true);assert.equal(r.signatureVerified,undefined)});
test('QA retains old behavior and rejects live',()=>{assert.equal(validateProviderPayment(baseline).amountPaidCents,715200);assert.throws(()=>validateProviderPayment(bundle()));assert.throws(()=>requireLiveInitialOrder(baseline,order))});
test('exact production boundary',()=>{assert.equal(liveInitialBoundary(env),true);for(const p of [{VERCEL_ENV:'preview'},{STRIPE_SECRET_KEY:'sk_test_fixture'},{GARCILOGA_PRICING_V21_LIVE_WEBHOOK:'0'}])assert.equal(liveInitialBoundary({...env,...p}),false)});
test('wrong tenant, SKU, quantity and unverified tax denied',()=>{for(const p of [{...order,organizationId:id},{...order,priceId:'price_old'},{...order,seats:6}])assert.throws(()=>requireLiveInitialOrder(bundle(),p));const b=bundle();b.invoice.total_taxes[0].taxability_reason='not_collecting';assert.throws(()=>requireLiveInitialOrder(b,order),/V21_TAX_NOT_VERIFIED/)});
test('owned events fail closed when disabled or unsupported',async()=>{const b=bundle();assert.equal(ownsV21Metadata(b.event),true);assert.equal(ownsV21Metadata({data:{object:{metadata:{scope:'other'}}}}),false);await assert.rejects(()=>processSignedV21Initial({event:b.event,env:{...env,GARCILOGA_PRICING_V21_LIVE_WEBHOOK:'0'}}),/V21_LIVE_DISABLED/);await assert.rejects(()=>processSignedV21Initial({event:{...b.event,type:'invoice.payment_failed'},env}),/V21_LIFECYCLE_NOT_READY/)});
test('acknowledgment requires exact committed result',async()=>{const b=bundle(),stripe={invoices:{retrieve:async()=>b.invoice},subscriptions:{retrieve:async()=>b.subscription},checkout:{sessions:{retrieve:async()=>b.session,listLineItems:async()=>b.sessionLines}},invoicePayments:{list:async()=>b.payments},paymentIntents:{retrieve:async()=>b.intent},charges:{retrieve:async()=>b.charge}};let seen=false;const args={event:b.event,env,stripe,loadOrder:async()=>order,accept:async r=>{seen=true;assert.equal(r.signatureVerified,true);return {outcome:'license_active',orderId:id,invoiceId:b.invoice.id}}};assert.equal(await processSignedV21Initial(args),true);assert.equal(seen,true);await assert.rejects(()=>processSignedV21Initial({...args,accept:async()=>({outcome:'license_active',orderId:org,invoiceId:b.invoice.id})}),/V21_COMMIT_NOT_CONFIRMED/)});

test('canonical ownership catches modern, expanded and legacy Stripe price references',()=>{
 const shapes=[
  {items:{data:[{price:sku}]}},
  {items:{data:[{price:{id:sku}}]}},
  {items:{data:[{plan:{id:sku}}]}},
  {lines:{data:[{pricing:{price_details:{price:sku}}}]}},
  {lines:{data:[{pricing:{price_details:{price:{id:sku}}}}]}},
  {lines:{data:[{price:{id:sku}}]}},
  {line_items:{data:[{price:sku}]}},
  {subscription:{items:{data:[{price:{id:sku}}]}}},
  {subscription_details:{metadata:{scope:meta.scope}}},
  {subscription:{metadata:{scope:meta.scope}}}
 ];
 for(const object of shapes)assert.equal(ownsV21Metadata({data:{object}}),true);
});
test('legacy, QA scope and malformed containers do not claim unrelated events',()=>{
 for(const object of [{},{items:{data:null}},{lines:{data:{price:sku}}},{items:{data:[null,{price:'price_unrelated'}]}},{metadata:{scope:'garciloga_pricing_v2_1_test'}},{metadata:{price:sku}},{lines:{data:[{price:sku+'x'}]}}])assert.equal(ownsV21Metadata({data:{object}}),false);
 assert.equal(ownsV21Metadata(null),false);
});
test('unsupported owned event never calls the order reader or grants access',async()=>{
 const event={type:'invoice.payment_failed',livemode:true,data:{object:{lines:{data:[{price:{id:sku}}]}}}};
 await assert.rejects(()=>processSignedV21Initial({event,env,loadOrder:async()=>{throw Error('UNEXPECTED_READ')},accept:async()=>{throw Error('UNEXPECTED_WRITE')}}),/V21_LIFECYCLE_NOT_READY/);
});

function renewalFixture() {
 const payment = bundle();
 payment.invoice.billing_reason = 'subscription_cycle';
 payment.invoice.parent.subscription_details.metadata = {};
 payment.event.data.object.billing_reason = 'subscription_cycle';
 payment.event.data.object.lines = payment.invoice.lines;
 delete payment.event.data.object.parent;
 payment.subscription.items.data[0].id = 'si_renewal';
 payment.invoice.lines.data[0].parent.subscription_item_details.subscription_item = 'si_renewal';
 const paidOrder = {...order, status:'paid', subscriptionId:payment.subscription.id};
 const stripe = {
  invoices:{retrieve:async () => payment.invoice},
  subscriptions:{retrieve:async () => payment.subscription},
  invoicePayments:{list:async () => payment.payments},
  paymentIntents:{retrieve:async () => payment.intent},
  charges:{retrieve:async () => payment.charge}
 };
 return {payment,paidOrder,stripe};
}

test('same-terms renewal correlates by canonical price and provider subscription without invoice metadata', async () => {
 const {payment,paidOrder,stripe} = renewalFixture();
 const result = await processSignedV21Initial({
  event:payment.event, env, stripe,
  loadOrder:async (orderId,organizationId) => {
   assert.deepEqual([orderId,organizationId],[id,org]);
   return paidOrder;
  },
  accept:async receipt => {
   assert.equal(receipt.billingReason,'subscription_cycle');
   assert.equal(receipt.sessionId,paidOrder.sessionId);
   assert.equal(receipt.subscriptionId,paidOrder.subscriptionId);
   assert.equal(receipt.signatureVerified,true);
   return {outcome:'duplicate',orderId:id,invoiceId:payment.invoice.id};
  }
 });
 assert.equal(result,true);
});

test('same-terms renewal denies changed terms, wrong customer or tenant, and refunded or disputed payments', async () => {
 const tamperers = [
  (payment,paidOrder) => {paidOrder.subscriptionId = 'sub_other';},
  (payment,paidOrder) => {paidOrder.customerId = 'cus_other';},
  (payment,paidOrder) => {paidOrder.seats = 6;},
  (payment) => {payment.invoice.lines.data[0].parent.subscription_item_details.proration = true;},
  (payment) => {payment.invoice.lines.data[0].parent.subscription_item_details.subscription_item = 'si_other';},
  (payment) => {payment.invoice.parent.subscription_details.metadata = {...meta,organization_id:id};},
  (payment) => {payment.charge.amount_refunded = 100;},
  (payment) => {payment.charge.disputed = true;},
  (payment) => {payment.invoice.total_taxes[0].taxability_reason = 'not_collecting';},
  (payment) => {payment.subscription.latest_invoice = 'in_later';}
 ];
 for (const tamper of tamperers) {
  const {payment,paidOrder,stripe} = renewalFixture();
  tamper(payment,paidOrder);
  let writes = 0;
  await assert.rejects(() => processSignedV21Initial({
   event:payment.event, env, stripe, loadOrder:async () => paidOrder,
   accept:async () => {writes++; throw Error('UNEXPECTED_WRITE');}
  }));
  assert.equal(writes,0);
 }
});
