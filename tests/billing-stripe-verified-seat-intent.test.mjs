import test from 'node:test';
import assert from 'node:assert/strict';
import {verifiedStripeTestSeatReduction} from '../lib/billing/stripe-verified-seat-intent.ts';
const prices={starter:'price_abc123',pro:'price_def456'};
const invoice={id:'in_test123',status:'paid',subscriptionId:'sub_testOnly001',customerId:'cus_abc001',paidOutOfBand:false};
const snapshot={livemode:false,subscriptionId:'sub_testOnly001',customerId:'cus_abc001',status:'active',cancelAtPeriodEnd:false,pendingUpdate:false,scheduleId:null,latestInvoice:invoice,items:[{id:'si_abc',priceId:prices.starter,quantity:7,price:{currency:'mxn',unit_amount:24900,billing_scheme:'per_unit',recurring:{interval:'month',interval_count:1,usage_type:'licensed'}}}],verifiedAt:'2026-10-16T00:00:00Z',currentRenewalAt:'2026-11-16T00:00:00Z',upcomingInvoiceFinalized:false};
const ownership={organizationId:'f9320ea2-b35c-42fa-89de-e133ebba6ed6',requesterId:'a220ea11-1111-4111-8111-111111111111',approvedActorId:'a220ea11-1111-4111-8111-111111111111',orderSubscriptionId:snapshot.subscriptionId,orderCustomerId:snapshot.customerId,plan:'starter',contractedSeats:7,orderRequestedSeats:7,occupiedSeats:5,requestId:'121a7f62-b35c-42fa-89de-e133ebba6ed6'};
const propose=(a={},b={},c=5)=>verifiedStripeTestSeatReduction({...snapshot,...a},{...ownership,...b},prices,c);
const rejects=(a,b,code,c=5)=>assert.throws(()=>propose(a,b,c),{message:code});
test('verified Stripe Test Starter 7→5 returns non-mutating renewal intent',()=>{
 const p=propose();assert.equal(p.monthlyBaseSavingsCents,49800);assert.equal(p.effectiveAt,'2026-11-16T00:00:00.000Z');assert.equal(p.applyStripe,false);
});
test('livemode never enters Stripe Test adapter',()=>rejects({livemode:true},{},'TEST_MODE_ONLY'));
test('unknown or changed organization requester cannot authorize',()=>rejects({},{approvedActorId:'other'},'REQUESTER_NOT_AUTHORIZED'));
test('customer or subscription mismatch blocks cross-tenant modification',()=>{
 rejects({customerId:'cus_other'},{},'SUBSCRIPTION_OWNERSHIP_MISMATCH');rejects({subscriptionId:'sub_other'},{},'SUBSCRIPTION_OWNERSHIP_MISMATCH');
});
test('inactive, ending, pending or scheduled subscription cannot be reduced',()=>{
 rejects({status:'past_due'},{},'SUBSCRIPTION_NOT_RENEWABLE');rejects({cancelAtPeriodEnd:true},{},'SUBSCRIPTION_NOT_RENEWABLE');
 rejects({pendingUpdate:true},{},'STRIPE_CHANGE_REQUIRES_RECONCILIATION');rejects({scheduleId:'sub_sched_other'},{},'STRIPE_CHANGE_REQUIRES_RECONCILIATION');
});
test('do not replace or truncate combined subscription items',()=>rejects({items:[...snapshot.items,...snapshot.items]},{},'COMBINED_ITEMS_REQUIRE_REVIEW'));
test('prevents mismatch in contracted, requested and actual Stripe seats',()=>{
 rejects({items:[{...snapshot.items[0],quantity:8}]},{},'SEAT_QUANTITY_MISMATCH');rejects({},{orderRequestedSeats:6},'SEAT_QUANTITY_MISMATCH');
});
test('price must match approved ID and exact recurring licensed semantics',()=>{
 rejects({items:[{...snapshot.items[0],priceId:'price_other'}]},{},'PRICE_NOT_VERIFIED');
 rejects({items:[{...snapshot.items[0],price:{...snapshot.items[0].price,unit_amount:25000}}]},{},'PRICE_NOT_VERIFIED');
});
test('paid invoice must match subscription and customer and cannot be paid out of band',()=>{
 rejects({latestInvoice:null},{},'PAID_INVOICE_NOT_VERIFIED');rejects({latestInvoice:{...invoice,status:'open'}},{},'PAID_INVOICE_NOT_VERIFIED');
 rejects({latestInvoice:{...invoice,paidOutOfBand:true}},{},'PAID_INVOICE_NOT_VERIFIED');
 rejects({latestInvoice:{...invoice,customerId:'cus_other'}},{},'PAID_INVOICE_NOT_VERIFIED');
});
test('post-finalization effective date must be separately verified',()=>{
 rejects({upcomingInvoiceFinalized:true},{},'NEXT_ELIGIBLE_RENEWAL_REQUIRED');
 assert.equal(propose({upcomingInvoiceFinalized:true,nextUnfinalizedRenewalAt:'2026-12-16T00:00:00Z'}).effectiveAt,'2026-12-16T00:00:00.000Z');
});
test('pending reservation below target blocks team downsizing',()=>rejects({},{occupiedSeats:6},'SEATS_BELOW_OCCUPANCY'));
