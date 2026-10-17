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
 assert.match(sql,/status=case when p_confirmed and v_reason is null then 'scheduled' else 'needs_reconciliation' end/);
 assert.match(sql,/last_error_code=case when p_confirmed then v_reason else 'STRIPE_OUTCOME_UNKNOWN' end/);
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
 assert.match(receipt,/plan_name=v_intent\.plan_name/);
 assert.match(receipt,/valid_until>now\(\) and valid_until>v_intent\.effective_at/);
});
test('disposable PostgreSQL suite explicitly exercises replay and deadlines',()=>{
 for(const marker of ['RENEWAL_NOT_DUE','CONTRACT_NOT_SYNCED','RECEIPT_REPLAY_MISMATCH','REDUCTION_BELOW_RESERVED_SEATS','needs_reconciliation','evt_late222'])
  assert.ok(dbTests.includes(marker),marker);
});


test('all five mutating Billing functions have valid PostgreSQL bodies and read-only capacity RPC exists',()=>{
 const names=[
  'billing_enqueue_seat_reduction',
  'billing_claim_seat_reduction',
  'billing_finish_seat_reduction',
  'billing_record_seat_renewal',
  'billing_future_seat_capacity',
  'billing_release_reconciled_seat_reduction'
 ];
 const definitions=sql.split(/(?=create function public\.billing_)/).filter(x=>x.startsWith('create function public.billing_'));
 assert.equal(definitions.length,names.length);
 for(let i=0;i<4;i++){
  const body=definitions[i];
  assert.ok(body.startsWith('create function public.'+names[i]+'('),names[i]);
  assert.match(body,/language plpgsql security invoker set search_path='' as \$\$\n/);
  assert.match(body,/\nend \$\$;\n/);
  assert.doesNotMatch(body,/as \$(?!\$)|\nend \$(?!\$)/);
  assert.equal((body.match(/\$\$/g)||[]).length,2,names[i]);
 }
 assert.match(definitions[4],/returns integer language sql stable security invoker set search_path='' as \$\$/);
 assert.ok(definitions[5].startsWith('create function public.billing_release_reconciled_seat_reduction('));
 assert.match(definitions[5],/returns boolean language plpgsql security invoker set search_path='' as \$\$/);
 assert.match(definitions[5],/\nend \$\$;/);
 assert.equal((definitions[5].match(/\$\$/g)||[]).length,2);
});
test('claim takes the organization lock before consulting reserved occupancy',()=>{
 const claim=sql.split('create function public.billing_claim_seat_reduction(')[1]?.split('revoke all on function public.billing_claim_seat_reduction')[0];
 assert.ok(claim);
 const orderLock=claim.indexOf('where id=v_order_id for update');
 const orgLock=claim.indexOf('perform 1 from public.organizations where id=v_org and active for update');
 const intentLock=claim.indexOf('where id=p_id for update');
 const count=claim.indexOf('v_used=public.company_seat_usage(v_org)');
 assert.ok(orderLock>0 && orgLock>orderLock && intentLock>orgLock && count>intentLock);
 assert.match(claim,/v_intent\.seat_order_id<>v_order_id/);
 assert.match(claim,/RESERVATIONS_EXCEED_TARGET/);
 assert.match(claim,/CONTRACT_REVALIDATION_REQUIRED/);
 assert.match(claim,/RENEWAL_DEADLINE_PASSED/);
 assert.match(claim,/status='needs_reconciliation'/);
});


test('paid renewal updates the Billing order and receipt in one SQL transaction',()=>{
 const sync=receipt.indexOf('update public.company_seat_orders');
 const conflict=receipt.indexOf("if not found then raise exception 'SEAT_ORDER_CHANGED'",sync);
 const insert=receipt.indexOf('insert into public.billing_seat_reduction_receipts');
 const applied=receipt.indexOf("set status='applied'");
 assert.ok(sync>0&&conflict>sync&&insert>conflict&&applied>insert);
 assert.match(receipt,/and requested_seats=v_intent\.current_seats/);
 assert.match(receipt,/set requested_seats=v_intent\.target_seats,updated_at=now\(\)/);
 assert.ok(dbTests.includes('SEAT_ORDER_CHANGED'));
 assert.ok(dbTests.includes('quantities.rows.find'));
});


test('Billing enqueuer matches existing order-then-organization lock ordering',()=>{
 const existing=readFileSync(fileURLToPath(new URL('../supabase/migrations/20261008081159_owner_and_seat_billing.sql',import.meta.url)),'utf8');
 const baseline=existing.slice(existing.indexOf('create function public.sync_company_seat_subscription('));
 const baseOrder=baseline.indexOf('where id=p_order for update');
 const baseOrg=baseline.indexOf('where id=org for update');
 assert.ok(baseOrder>0&&baseOrg>baseOrder,'existing synchronizer lock order');
 const enqueue=sql.split('create function public.billing_enqueue_seat_reduction(')[1]?.split('revoke all on function public.billing_enqueue_seat_reduction')[0]??'';
 const order=enqueue.indexOf('where organization_id=p_org and stripe_subscription_id=p_subscription for update');
 const org=enqueue.indexOf('where id=p_org and active for update');
 const reservation=enqueue.indexOf('v_used=public.company_seat_usage(p_org)');
 assert.ok(order>0&&org>order&&reservation>org,'Billing must match lock order');
});
test('renewal receipt follows existing order-organization-intent locking',()=>{
 const order=receipt.indexOf('where id=v_order_id for update');
 const org=receipt.indexOf('where id=v_org for update');
 const intent=receipt.indexOf('where id=p_intent for update');
 assert.ok(order>0&&org>order&&intent>org);
 assert.match(receipt,/v_intent\.organization_id<>v_org/);
 assert.match(receipt,/v_intent\.seat_order_id<>v_order_id/);
});
test('post-Stripe race is detected without discarding verified schedule',()=>{
 const finish=sql.split('create function public.billing_finish_seat_reduction(')[1]?.split('revoke all on function public.billing_finish_seat_reduction')[0]??'';
 const order=finish.indexOf('where id=v_order_id for update');
 const org=finish.indexOf('where id=v_org for update');
 const intent=finish.indexOf('where id=p_id for update');
 const usage=finish.indexOf('public.company_seat_usage(v_org)');
 assert.ok(order>0&&org>order&&intent>org&&usage>intent);
 assert.match(finish,/v_intent\.seat_order_id<>v_order_id/);
 for(const warning of ['RESERVATIONS_CHANGED_AFTER_STRIPE','CONTRACT_CHANGED_AFTER_STRIPE','RENEWAL_DEADLINE_PASSED'])
  assert.ok(finish.includes(warning),warning);
 assert.match(finish,/schedule_id=coalesce\(p_schedule_id,schedule_id\)/);
 assert.match(finish,/status=case when p_confirmed and v_reason is null then 'scheduled' else 'needs_reconciliation' end/);
 assert.ok(dbTests.includes('sub_sched_late222'));
});

test('post-Stripe confirmation also rechecks owner and organization status',()=>{
 const finish=sql.split('create function public.billing_finish_seat_reduction(')[1]?.split('revoke all on function public.billing_finish_seat_reduction')[0]??'';
 assert.match(finish,/ORGANIZATION_DISABLED_AFTER_STRIPE/);
 assert.match(finish,/join public\.profiles p on p\.id=v_intent\.requested_by and p\.status='active'/);
 assert.match(finish,/m\.user_id=v_intent\.requested_by and m\.active and m\.role='owner'/);
 assert.ok(dbTests.includes('owner deactivation during provider call'));
 assert.ok(dbTests.includes('sub_sched_revoked222'));
});

test('claim and finish serialize against subscription sync using an order row lock',()=>{
 for(const name of ['billing_claim_seat_reduction','billing_finish_seat_reduction']){
  const code=sql.split('create function public.'+name+'(')[1]?.split('revoke all on function public.'+name)[0]??'';
  const order=code.indexOf('where id=v_order_id for update');
  const org=code.indexOf('where id=v_org');
  const intent=code.indexOf('where id=p_id for update');
  assert.ok(order>0&&org>order&&intent>org,name);
  assert.match(code,/v_intent\.seat_order_id<>v_order_id/);
 }
});

test('unconfirmed Stripe results retain known schedule for manual recovery',()=>{
 const finish=sql.split('create function public.billing_finish_seat_reduction(')[1]?.split('revoke all on function public.billing_finish_seat_reduction')[0]??'';
 assert.match(finish,/schedule_id=coalesce\(p_schedule_id,schedule_id\)/);
 assert.match(finish,/last_error_code=case when p_confirmed then v_reason else 'STRIPE_OUTCOME_UNKNOWN' end/);
 assert.match(finish,/p_schedule_id is not null and p_schedule_id !~/);
 assert.match(finish,/p_confirmed and p_schedule_id is null/);
 assert.ok(dbTests.includes('sub_sched_known223'));
 assert.ok(dbTests.includes('known schedule ID is retained'));
});

test('Identity may read an unresolved future seat cap only using service role',()=>{
 const n='billing_future_seat_capacity';
 assert.match(sql,new RegExp('create function public\\.'+n+'\\(p_org uuid\\)'));
 assert.match(sql,/returns integer language sql stable security invoker set search_path='' as \$\$/);
 assert.match(sql,/min\(i\.target_seats\)/);
 for(const s of ['pending','processing','scheduled','needs_reconciliation'])
  assert.ok(sql.includes("'"+s+"'"));
 assert.match(sql,/revoke all on function public\.billing_future_seat_capacity\(uuid\) from public,anon,authenticated/);
 assert.match(sql,/grant execute on function public\.billing_future_seat_capacity\(uuid\) to service_role/);
 assert.ok(dbTests.includes('billing_future_seat_capacity'));
});


test('manual release RPC cannot unlock reserved seats without a fresh, tenant-bound authorization',()=>{
 const r=sql.split('create function public.billing_release_reconciled_seat_reduction(')[1]?.split('revoke all on function public.billing_release_reconciled_seat_reduction')[0]??'';
 const order=r.indexOf('where id=v_order_id for update');
 const org=r.indexOf('where id=v_org and active for update');
 const intent=r.indexOf('where id=p_intent for update');
 const update=r.indexOf("set status='cancelled'");
 assert.ok(order>0&&org>order&&intent>org&&update>intent);
 assert.match(r,/abs\(extract\(epoch from \(now\(\)-p_verified_at\)\)\)>120/);
 assert.match(r,/v_order\.stripe_customer_id is distinct from p_customer/);
 assert.match(r,/v_order\.organization_id is distinct from v_org/);
 assert.match(r,/v_order\.stripe_subscription_id is distinct from p_subscription/);
 assert.match(r,/v_intent\.schedule_id is distinct from p_schedule/);
 assert.match(r,/v_intent\.status not in \('scheduled','needs_reconciliation'\)/);
 assert.match(r,/v_intent\.effective_at<=now\(\)/);
 assert.match(r,/c\.seat_limit=v_intent\.current_seats/);
 assert.match(r,/v_order\.requested_seats<>v_intent\.current_seats/);
 assert.match(r,/SCHEDULE_VERIFIED_RELEASED/);
 assert.match(sql,/revoke all on function public\.billing_release_reconciled_seat_reduction\(uuid,text,text,text,timestamptz\)\s+from public,anon,authenticated/);
 assert.match(sql,/grant execute on function public\.billing_release_reconciled_seat_reduction\(uuid,text,text,text,timestamptz\)\s+to service_role/);
 for(const needle of ['RECONCILIATION_EVIDENCE_STALE','RECONCILIATION_OWNER_MISMATCH','billing_release_reconciled_seat_reduction','SCHEDULE_VERIFIED_RELEASED'])
  assert.ok(dbTests.includes(needle),needle);
});


test('renewal receipt revalidates occupancy under organization lock before downgrading order',()=>{
 const orgLock=receipt.indexOf('where id=v_org for update');
 const replay=receipt.indexOf("if v_receipt.stripe_event_id is not null then");
 const inactive=receipt.indexOf("then raise exception 'RENEWAL_ORGANIZATION_INACTIVE'");
 const capacity=receipt.indexOf('if public.company_seat_usage(v_org)>v_intent.target_seats');
 const reject=receipt.indexOf("then raise exception 'RENEWAL_CAPACITY_EXCEEDED'");
 const orderUpdate=receipt.indexOf('update public.company_seat_orders');
 assert.ok(orgLock>=0&&replay>orgLock&&inactive>replay&&capacity>inactive&&
           reject>capacity&&orderUpdate>reject);
 assert.ok(dbTests.includes("insert into public.billing_test_reservations values ($1,1)"));
 assert.ok(dbTests.includes("'RENEWAL_CAPACITY_EXCEEDED'"));
 assert.ok(dbTests.includes("'RENEWAL_ORGANIZATION_INACTIVE'"));
});


test('one invoice can be allocated to at most one reduction globally',()=>{
 assert.match(sql,/invoice_id text not null unique check\(invoice_id ~ '\^in_/);
 assert.ok(dbTests.includes('evt_cross_tenant111'));
 assert.ok(dbTests.includes('billing_seat_reduction_receipts_invoice_id_key'));
});
