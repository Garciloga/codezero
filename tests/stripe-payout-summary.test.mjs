import test from 'node:test';import assert from 'node:assert/strict';
import {stripePayoutSummary} from '../lib/stripe-payout-summary.ts';
const paid={payout_id:'po_qa1',amount_cents:13368,stripe_status:'paid',bank_confirmed:false,member_count:2};
const transit={payout_id:'po_qa2',amount_cents:10000,stripe_status:'in_transit',bank_confirmed:false,member_count:1};
test('cycle 34: Stripe paid does not count as bank confirmed',()=>{
 assert.deepEqual(stripePayoutSummary([paid,transit]),{
 count:2,memberCount:3,amountCents:23368,stripePaidCents:13368,stripeInTransitCents:10000,
 stripePendingCents:0,bankConfirmedCents:0,bankVerificationAvailable:false});
});
test('cycle 34: unknown status, bank-confirmed claim, duplicate and empty members rejected',()=>{
 for(const change of [{stripe_status:'bank_paid'},{bank_confirmed:true},{member_count:0},{amount_cents:NaN}])
 assert.throws(()=>stripePayoutSummary([{...paid,...change}]),/PAYOUT_REPORT_INVALID/);
 assert.throws(()=>stripePayoutSummary([paid,paid]),/PAYOUT_REPORT_INVALID/);
});
