import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';

// SOURCE-CONTRACT checks only. These are NOT PostgreSQL integration tests.
// Keep separate from billing-renewal-queue-db.test.mjs (PGlite engine).
const sql=readFileSync(fileURLToPath(new URL('../docs/billing/sql/renewal-seats-queue.draft.sql',import.meta.url)),'utf8');
const dbTests=readFileSync(fileURLToPath(new URL('./billing-renewal-queue-db.test.mjs',import.meta.url)),'utf8');
const receipt=sql.slice(sql.indexOf('create function public.billing_record_seat_renewal('));
test('Billing SQL remains a non-applied additive draft',()=>{
 assert.match(sql,/DRAFT SQL, NOT AN APPLIED MIGRATION/);
 assert.match(sql,/^begin;/m);assert.match(sql,/^commit;/m);
 assert.doesNotMatch(sql,/^\s*(drop|truncate|alter\s+table\s+public\.(?!billing_))/im);
});
test('both Billing queues have RLS enabled',()=>{
 for(const t of ['billing_seat_reduction_intents','billing_seat_reduction_receipts'])
  assert.match(sql,new RegExp('alter table public\\.'+t+' enable row level security;'));
});
test('anonymous and authenticated are denied queue access',()=>{
 for(const t of ['billing_seat_reduction_intents','billing_seat_reduction_receipts'])
  assert.match(sql,new RegExp('revoke all on public\\.'+t+' from public,anon,authenticated;'));
});
test('RPCs remain security-invoker only and inaccessible to browser roles',()=>{
 for(const n of ['billing_enqueue_seat_reduction','billing_claim_seat_reduction','billing_finish_seat_reduction','billing_record_seat_renewal']){
  assert.match(sql,new RegExp('create function public\\.'+n+'\\('));
  assert.match(sql,new RegExp('revoke all on function public\\.'+n+'\\('));
 }
 assert.doesNotMatch(sql,/security definer/i);
});
test('one unresolved reduction is enforced by database uniqueness',()=>{
 assert.match(sql,/create unique index billing_one_unresolved_reduction/);
 for(const status of ['pending','processing','scheduled','needs_reconciliation'])
  assert.match(sql,new RegExp("status in \\([^;]*'"+status+"'"));
});
test('worker claims only pending requests with an empty claim token',()=>{
 assert.match(sql,/where id=p_id and status='pending' and claim_token is null/);
 assert.match(sql,/status='processing',claim_token=p_claim_token/);
});
test('unknown provider outcomes never auto-retry',()=>{
 assert.match(sql,/status=case when p_confirmed then 'scheduled' else 'needs_reconciliation' end/);
 assert.match(sql,/where id=p_id and status='processing' and claim_token=p_claim_token/);
});
test('exact or same-invoice replays precede paid coverage checks',()=>{
 const idempotent=receipt.indexOf('where stripe_event_id=p_stripe_event_id');
 const sameInvoice=receipt.indexOf('invoice_id=p_invoice) then return false');
 const coverage=receipt.indexOf("then raise exception 'CONTRACT_NOT_SYNCED'");
 assert.ok(idempotent>=0&&sameInvoice>idempotent&&coverage>sameInvoice);
 assert.match(receipt,/RECEIPT_REPLAY_MISMATCH/);
});
test('new receipt is prohibited before due date and contract paid coverage',()=>{
 assert.match(receipt,/now\(\)<v_intent\.effective_at/);
 assert.match(receipt,/seat_limit=v_intent\.target_seats/);
 assert.match(receipt,/valid_until>now\(\) and valid_until>v_intent\.effective_at/);
});
test('disposable PostgreSQL suite explicitly exercises replay and deadlines',()=>{
 for(const marker of ['RENEWAL_NOT_DUE','CONTRACT_NOT_SYNCED','RECEIPT_REPLAY_MISMATCH','REDUCTION_BELOW_RESERVED_SEATS','needs_reconciliation','evt_late222'])
  assert.ok(dbTests.includes(marker),marker);
});
