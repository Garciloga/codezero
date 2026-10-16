import test from 'node:test';import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const s=readFileSync(new URL('../scripts/stripe-test-payout-qa.mjs',import.meta.url),'utf8');
test('cycle 33: Stripe payout runner requires test key and exactly QA credentials for write',()=>{
 for(const v of ["startsWith('sk_test_')",'lfbviwinvgcydgcpfezp.supabase.co',
   "flags.includes('--apply-qa')",'EXCLUSIVE_QA_GUARD','CODEZERO_ENVIRONMENT'])
 assert.ok(s.includes(v),v);
 assert.ok(s.indexOf('if(apply){')<s.indexOf("rpc('finance_record_stripe_payout'"));
});
test('cycle 33: payout scan requires complete pagination and source evidence before write',()=>{
 for(const v of ['stripe.payouts.list','stripe.balanceTransactions.list','collectStripeBalanceEvidence',
   'validatedStripePayout','UNSUPPORTED_PAYOUT_COMPONENT','PAYOUT_SCAN_INCOMPLETE',
   'bankConfirmed:false','bankStatementVerified:false'])
 assert.ok(s.includes(v),v);
});
