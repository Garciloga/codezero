import test from 'node:test';import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const route=readFileSync(new URL('../app/api/internal/finance/stripe-evidence/route.ts',import.meta.url),'utf8');
const script=readFileSync(new URL('../scripts/stripe-test-balance-check.mjs',import.meta.url),'utf8');
test('cycle 24: financial evidence route authorizes access before privileged DB read',()=>{
 assert.ok(route.indexOf("requireInternalPermission(user.id,'finance.view')")<
   route.indexOf("rpc('finance_stripe_balance_snapshot')"));
 for(const s of ["UNAUTHENTICATED","FORBIDDEN","FINANCE_EVIDENCE_INVALID","Cache-Control","no-store"])
 assert.ok(route.includes(s),s);
});
test('cycle 25: Stripe diagnostic is test-mode and read-only',()=>{
 assert.ok(script.includes("startsWith('sk_test_')"));
 assert.ok(script.includes('stripe.balanceTransactions.list'));
 assert.ok(script.includes('bankSettlementVerified:false'));
 assert.ok(!script.includes('stripe.refunds.create'));
 assert.ok(!script.includes('stripe.charges.create'));
});
