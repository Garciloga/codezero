import test from 'node:test';
import assert from 'node:assert/strict';
import {verifyStripeTestRenewalReceipt} from '../lib/billing/verify-renewal-receipt.ts';

const prices={starter:'price_starter123',pro:'price_pro123'};
const intent={
 id:'f9320ea2-b35c-42fa-89de-e133ebba6ed6',
 organizationId:'f9320ea2-b35c-42fa-89de-e133ebba6ed7',
 subscriptionId:'sub_paid123',customerId:'cus_owner123',
 scheduleId:'sub_sched_paid123',plan:'starter',targetSeats:5,
 effectiveAt:'2026-10-15T00:00:00Z',status:'scheduled'
};
const invoice={
 livemode:false,webhookSignatureValid:true,invoiceRetrieved:true,paymentSourceVerified:true,
 eventId:'evt_invoicepaid123',invoiceId:'in_paid123',status:'paid',paidOutOfBand:false,
 customerId:intent.customerId,subscriptionId:intent.subscriptionId,scheduleId:intent.scheduleId,
 periodStart:'2026-10-15T00:00:00Z',periodEnd:'2026-11-15T00:00:00Z',verifiedAt:'2026-10-16T00:00:00Z',
 currency:'mxn',subtotalCents:124500,amountPaidCents:144420,taxCents:19920,
 lines:[{priceId:prices.starter,quantity:5,subtotalCents:124500}]
};
const verify=(a={},b={})=>verifyStripeTestRenewalReceipt({...intent,...a},{...invoice,...b},prices);
const blocked=(a,b,message)=>assert.throws(()=>verify(a,b),{message});
test('checked Stripe Test invoice yields an intent only, without remote writes',()=>{
 const r=verify();assert.equal(r.paidBaseCents,124500);assert.equal(r.paidTaxCents,19920);
 assert.equal(r.applyStripe,false);assert.equal(r.requiresContractSync,true);
});
test('live invoices can never pass',()=>blocked({},{livemode:true},'TEST_ONLY_RECEIPT'));
test('signature, retrieved object and source must all be separately verified',()=>{
 for(const key of ['webhookSignatureValid','invoiceRetrieved','paymentSourceVerified'])
  blocked({},{[key]:false},'UNVERIFIED_PROVIDER_EVIDENCE');
});
test('an unconfirmed, applied or failed intent cannot generate new receipt',()=>{
 for(const status of ['pending','processing','needs_reconciliation','applied','cancelled'])
  blocked({status},{},'INTENT_NOT_SCHEDULED');
});
test('subscription, customer and schedule ownership are strict',()=>{
 blocked({},{customerId:'cus_other'},'RENEWAL_OWNER_MISMATCH');
 blocked({},{subscriptionId:'sub_other'},'RENEWAL_OWNER_MISMATCH');
 blocked({},{scheduleId:'sub_sched_other'},'RENEWAL_OWNER_MISMATCH');
});
test('event and invoice IDs must be provider-shaped',()=>{
 blocked({},{eventId:'bad'},'INVALID_STRIPE_REFERENCE');
 blocked({},{invoiceId:'not_invoice'},'INVALID_STRIPE_REFERENCE');
});
test('the intended effective date must have arrived',()=>blocked({effectiveAt:'2026-11-16T00:00:00Z'},{},'RENEWAL_PERIOD_NOT_DUE'));
test('current-cycle invoice cannot masquerade as future renewal',()=>blocked({},{periodStart:'2026-09-15T00:00:00Z'},'RENEWAL_PERIOD_NOT_DUE'));
test('invoice period must advance strictly and verification must be current',()=>{
 blocked({},{periodEnd:invoice.periodStart},'RENEWAL_PERIOD_NOT_DUE');
 blocked({},{verifiedAt:'2026-10-14T00:00:00Z'},'RENEWAL_PERIOD_NOT_DUE');
});
test('an out-of-band paid mark is insufficient',()=>{
 blocked({},{paidOutOfBand:true},'UNVERIFIED_PAID_INVOICE');
 blocked({},{status:'open'},'UNVERIFIED_PAID_INVOICE');
});
test('a different Price ID or seat count is rejected',()=>{
 blocked({},{lines:[{...invoice.lines[0],priceId:'price_wrong'}]},'RENEWAL_LINE_MISMATCH');
 blocked({},{lines:[{...invoice.lines[0],quantity:7}]},'RENEWAL_LINE_MISMATCH');
 blocked({},{lines:[...invoice.lines,...invoice.lines]},'RENEWAL_LINE_MISMATCH');
});
test('incorrect base, tax, paid amount or currency cannot be reconciled',()=>{
 blocked({},{subtotalCents:0},'RENEWAL_AMOUNT_MISMATCH');
 blocked({},{amountPaidCents:12345},'RENEWAL_AMOUNT_MISMATCH');
 blocked({},{taxCents:-1},'RENEWAL_AMOUNT_MISMATCH');
 blocked({},{currency:'usd'},'RENEWAL_AMOUNT_MISMATCH');
});
test('unsupported reduced seat total and invalid plan fail closed',()=>{
 blocked({targetSeats:4},{},'INVALID_PAID_TEAM_PLAN');
 blocked({plan:'enterprise'},{},'INVALID_PAID_TEAM_PLAN');
});
test('invalid normalized date cannot pass just because Date.parse corrected it',()=>blocked({effectiveAt:'2026-02-30T00:00:00Z'},{},'INVALID_RENEWAL_TIMESTAMP'));


test('invoice from second or third renewal cannot apply the first reduction',()=>{
 blocked({},{
  periodStart:'2026-11-15T00:00:00Z',
  periodEnd:'2026-12-15T00:00:00Z',
  verifiedAt:'2026-11-16T00:00:00Z'
 },'RENEWAL_PERIOD_NOT_DUE');
});
test('invoice whose service period already ended cannot activate expired evidence',()=>{
 blocked({},{verifiedAt:'2026-11-15T00:00:00Z'},'RENEWAL_PERIOD_NOT_DUE');
 blocked({},{verifiedAt:'2027-01-01T00:00:00Z'},'RENEWAL_PERIOD_NOT_DUE');
});
test('later start within the same period is not a substitute for the exact renewal boundary',()=>{
 blocked({},{periodStart:'2026-10-16T00:00:00Z'},'RENEWAL_PERIOD_NOT_DUE');
});
test('exact paid service period including instant before its end still qualifies',()=>{
 const r=verify({}, {verifiedAt:'2026-11-14T23:59:59Z'});
 assert.equal(r.periodStart,'2026-10-15T00:00:00Z');
 assert.equal(r.requiresContractSync,true);
});
