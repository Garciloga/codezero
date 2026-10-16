import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
const sql=readFileSync(new URL('../supabase/drafts/2026-10/stripe-webhook-lease-claim.DRAFT.sql',import.meta.url),'utf8');
test('cycle 12: webhook claim is atomic under unique conflict and token fenced',()=>{
 for(const needle of ['ON CONFLICT(event_id) DO UPDATE','processed','busy','claimed',"INTERVAL '5 minutes'",'claim_token=EXCLUDED.claim_token',"claim_token=p_claim AND status='processing'"])
  assert.ok(sql.includes(needle),needle);
 assert.ok(!sql.includes('SECURITY DEFINER'));
 assert.equal((sql.match(/VOLATILE SECURITY INVOKER/g)||[]).length,2);
});
test('cycle 12: webhook claim and finish RPC are restricted to service role',()=>{
 for(const fn of ['stripe_claim_webhook_event','stripe_finish_webhook_event']){
  assert.match(sql,new RegExp('REVOKE ALL ON FUNCTION public\\.'+fn));
  assert.match(sql,new RegExp('GRANT EXECUTE ON FUNCTION public\\.'+fn));
 }
});
