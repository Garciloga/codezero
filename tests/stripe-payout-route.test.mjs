import test from 'node:test';import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('cycle 34: privileged payout read only after session and finance permission',()=>{
 const s=read('app/api/internal/finance/payouts/route.ts');
 assert.ok(s.indexOf("requireInternalPermission(user.id,'finance.view')")<s.indexOf("rpc('finance_stripe_payout_snapshot')"));
 for(const v of ['internalCenterEnabled()','UNAUTHENTICATED','FORBIDDEN','PAYOUT_REPORT_INVALID',"Cache-Control","no-store"])assert.ok(s.includes(v),v);
});
test('cycle 34: payout RPC locked to service role with 20k server-side budget',()=>{
 const sql=read('supabase/drafts/2026-10/stripe-payout-snapshot.DRAFT.sql');
 for(const x of ['STABLE SECURITY INVOKER','LIMIT 20001','REVOKE ALL','TO service_role',"jsonb_array_length(result)>20000"])assert.ok(sql.includes(x),x);
});
