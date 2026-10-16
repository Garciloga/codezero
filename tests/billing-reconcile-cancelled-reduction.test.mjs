import test from 'node:test';
import assert from 'node:assert/strict';
import {verifyStripeTestScheduleCancellation} from '../lib/billing/reconcile-cancelled-reduction.ts';
const intent={id:'121a7f62-b35c-42fa-89de-e133ebba6ed6',organizationId:'f9320ea2-b35c-42fa-89de-e133ebba6ed6',seatOrderId:'213a7f62-b35c-42fa-89de-e133ebba6ed6',subscriptionId:'sub_testOnly001',customerId:'cus_testOnly001',scheduleId:'sub_sched_testOnly001',originalSeats:7,targetSeats:5,approvedPriceId:'price_testOnly001',plan:'starter',effectiveAt:'2026-11-15T00:00:00.000Z',status:'needs_reconciliation'};
const snapshot={livemode:false,scheduleRetrieved:true,subscriptionRetrieved:true,latestInvoiceRetrieved:true,invoicePaymentVerified:true,schedule:{id:intent.scheduleId,status:'released',subscriptionId:null,releasedSubscriptionId:intent.subscriptionId,customerId:intent.customerId},subscription:{id:intent.subscriptionId,customerId:intent.customerId,status:'active',cancelAtPeriodEnd:false,pendingUpdate:false,periodEnd:intent.effectiveAt,items:[{priceId:intent.approvedPriceId,quantity:7}]},latestInvoice:{status:'paid',paidOutOfBand:false,subscriptionId:intent.subscriptionId,customerId:intent.customerId,periodStart:'2026-10-15T00:00:00.000Z',periodEnd:intent.effectiveAt,currency:'mxn',subtotalCents:7*24900,taxCents:0,amountPaidCents:7*24900,lines:[{priceId:intent.approvedPriceId,quantity:7,subtotalCents:7*24900}]},verifiedAt:'2026-10-16T12:00:00.000Z'};
const run=(a=intent,b=snapshot)=>verifyStripeTestScheduleCancellation(a,b);
function denied(a,b,code){assert.throws(()=>run(a,b),{message:code});}
test('released Stripe TEST schedule leaves old seven paid seats; returns manual review only',()=>{const x=run();assert.equal(x.action,'authorize_manual_release_review');assert.equal(x.requiresDatabaseLockAndFreshRead,true);assert.equal(x.mayMutateStripe,false);assert.equal(x.seatOrderId,intent.seatOrderId);});
test('canceled schedule is unsafe because Stripe also cancels its subscription',()=>denied(intent,{...snapshot,schedule:{...snapshot.schedule,status:'canceled'}},'SCHEDULE_NOT_RELEASED'));
test('Live schedule is never accepted',()=>denied(intent,{...snapshot,livemode:true},'STRIPE_TEST_ONLY'));
test('missing fetched Stripe evidence fails closed',()=>{for(const key of ['scheduleRetrieved','subscriptionRetrieved','latestInvoiceRetrieved','invoicePaymentVerified'])denied(intent,{...snapshot,[key]:false},'RECONCILIATION_EVIDENCE_INCOMPLETE');});
test('previously applied or cancelled reduction cannot release again',()=>{for(const status of ['applied','cancelled'])denied({...intent,status},snapshot,'INTENT_NOT_UNRESOLVED');});
test('missing Billing organization or order references are rejected',()=>{denied({...intent,organizationId:'bad'},snapshot,'RECONCILIATION_REFERENCE_INVALID');denied({...intent,seatOrderId:'bad'},snapshot,'RECONCILIATION_REFERENCE_INVALID');});
test('mismatched schedule, subscription, customer and invoice ownership fail',()=>{denied(intent,{...snapshot,schedule:{...snapshot.schedule,id:'sub_sched_other001'}},'RECONCILIATION_OWNER_MISMATCH');denied(intent,{...snapshot,subscription:{...snapshot.subscription,customerId:'cus_other001'}},'RECONCILIATION_OWNER_MISMATCH');denied(intent,{...snapshot,latestInvoice:{...snapshot.latestInvoice,subscriptionId:'sub_other001'}},'RECONCILIATION_OWNER_MISMATCH');});
test('active or completed Stripe schedule cannot release future capacity',()=>{for(const status of ['active','completed','not_started'])denied(intent,{...snapshot,schedule:{...snapshot.schedule,status}},'SCHEDULE_NOT_RELEASED');});
test('after renewal boundary the preview cannot approve release',()=>denied(intent,{...snapshot,verifiedAt:intent.effectiveAt},'RENEWAL_ALREADY_REACHED'));
test('pending update, cancellation and past-due subscription block release',()=>{denied(intent,{...snapshot,subscription:{...snapshot.subscription,pendingUpdate:true}},'SUBSCRIPTION_UNSTABLE');denied(intent,{...snapshot,subscription:{...snapshot.subscription,cancelAtPeriodEnd:true}},'SUBSCRIPTION_UNSTABLE');denied(intent,{...snapshot,subscription:{...snapshot.subscription,status:'past_due'}},'SUBSCRIPTION_UNSTABLE');});
test('different paid cycle end blocks release',()=>denied(intent,{...snapshot,subscription:{...snapshot.subscription,periodEnd:'2026-12-15T00:00:00.000Z'}},'SUBSCRIPTION_UNSTABLE'));
test('wrong quantity, price or multiple subscription items reject',()=>{denied(intent,{...snapshot,subscription:{...snapshot.subscription,items:[{priceId:intent.approvedPriceId,quantity:5}]}},'ORIGINAL_PAID_CAPACITY_NOT_RESTORED');denied(intent,{...snapshot,subscription:{...snapshot.subscription,items:[{priceId:'price_other001',quantity:7}]}},'ORIGINAL_PAID_CAPACITY_NOT_RESTORED');denied(intent,{...snapshot,subscription:{...snapshot.subscription,items:[...snapshot.subscription.items,...snapshot.subscription.items]}},'ORIGINAL_PAID_CAPACITY_NOT_RESTORED');});
test('unpaid or paid-out-of-band invoice is not accepted',()=>{denied(intent,{...snapshot,latestInvoice:{...snapshot.latestInvoice,status:'open'}},'LAST_INVOICE_NOT_VERIFIED_PAID');denied(intent,{...snapshot,latestInvoice:{...snapshot.latestInvoice,paidOutOfBand:true}},'LAST_INVOICE_NOT_VERIFIED_PAID');});
test('invalid timestamps fail closed',()=>denied(intent,{...snapshot,verifiedAt:'2026-02-30T00:00:00.000Z'},'RECONCILIATION_TIME_INVALID'));


test('paid invoice must cover the actual current billing cycle',()=>{
 for(const periodEnd of ['2026-10-14T00:00:00.000Z','2026-12-15T00:00:00.000Z'])
  denied(intent,{...snapshot,latestInvoice:{...snapshot.latestInvoice,periodEnd}},'LATEST_INVOICE_NOT_CURRENT_PERIOD');
 denied(intent,{...snapshot,latestInvoice:{...snapshot.latestInvoice,periodStart:'2026-11-15T00:00:00.000Z'}},'LATEST_INVOICE_NOT_CURRENT_PERIOD');
 denied(intent,{...snapshot,latestInvoice:{...snapshot.latestInvoice,periodStart:'2026-11-01T00:00:00.000Z'}},'LATEST_INVOICE_NOT_CURRENT_PERIOD');
});
test('paid invoice must match original paid seats and exact approved price',()=>{
 denied(intent,{...snapshot,latestInvoice:{...snapshot.latestInvoice,lines:[{...snapshot.latestInvoice.lines[0],quantity:5}]}},'LATEST_PAID_CAPACITY_MISMATCH');
 denied(intent,{...snapshot,latestInvoice:{...snapshot.latestInvoice,lines:[{...snapshot.latestInvoice.lines[0],priceId:'price_different001'}]}},'LATEST_PAID_CAPACITY_MISMATCH');
 denied(intent,{...snapshot,latestInvoice:{...snapshot.latestInvoice,lines:[...snapshot.latestInvoice.lines,...snapshot.latestInvoice.lines]}},'LATEST_PAID_CAPACITY_MISMATCH');
});
test('a zero-dollar or discounted invoice cannot release full-price seats',()=>{
 denied(intent,{...snapshot,latestInvoice:{...snapshot.latestInvoice,subtotalCents:0,amountPaidCents:0}},'LATEST_PAID_CAPACITY_MISMATCH');
 denied(intent,{...snapshot,latestInvoice:{...snapshot.latestInvoice,lines:[{...snapshot.latestInvoice.lines[0],subtotalCents:0}]}},'LATEST_PAID_CAPACITY_MISMATCH');
});
test('currency, tax and paid totals must reconcile exactly',()=>{
 denied(intent,{...snapshot,latestInvoice:{...snapshot.latestInvoice,currency:'usd'}},'LATEST_PAID_CAPACITY_MISMATCH');
 denied(intent,{...snapshot,latestInvoice:{...snapshot.latestInvoice,taxCents:-1}},'LATEST_PAID_CAPACITY_MISMATCH');
 denied(intent,{...snapshot,latestInvoice:{...snapshot.latestInvoice,amountPaidCents:99999}},'LATEST_PAID_CAPACITY_MISMATCH');
});
test('verified tax is allowed when amount paid equals full base plus tax',()=>{
 const cents=7*24900;
 assert.equal(run(intent,{...snapshot,latestInvoice:{...snapshot.latestInvoice,taxCents:27900,amountPaidCents:cents+27900}}).mayMutateStripe,false);
});
test('unrecognized plan cannot approve a seat cancellation',()=>{
 denied({...intent,plan:'enterprise'},snapshot,'RECONCILIATION_PLAN_INVALID');
});


test('released schedule must reference the exact original subscription',()=>{
 denied(intent,{...snapshot,schedule:{...snapshot.schedule,releasedSubscriptionId:'sub_other001'}},'RELEASED_SUBSCRIPTION_MISMATCH');
 denied(intent,{...snapshot,schedule:{...snapshot.schedule,releasedSubscriptionId:null}},'RELEASED_SUBSCRIPTION_MISMATCH');
 denied(intent,{...snapshot,schedule:{...snapshot.schedule,subscriptionId:intent.subscriptionId}},'RELEASED_SUBSCRIPTION_MISMATCH');
});
