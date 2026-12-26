import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');

test('sequential QA write gates default OFF and cannot use Stripe Live',()=>{
 const s=read('lib/enterprise-qa-v2-seat-actions-server.ts');
 assert.match(s,/enterpriseQaSeatRequestsEnabled\(env\)/);
 assert.match(s,/enterpriseQaSeatOwnerDecisionsEnabled\(env\)/);
 for(const flag of [
  'GARCILOGA_ENTERPRISE_QA_SEAT_V2_SCHEMA_VERIFIED',
  'GARCILOGA_ENTERPRISE_QA_SEAT_V2_REQUEST_WRITES',
  'GARCILOGA_ENTERPRISE_QA_SEAT_V2_OWNER_REVIEW_WRITES',
  'GARCILOGA_ENTERPRISE_QA_SEAT_V2_REQUEST_MAX_CENTS'
 ])assert.ok(s.includes(flag),flag);
 assert.match(s,/startsWith\('sk_test_'\)/);
 assert.doesNotMatch(s,/stripe\.subscriptions\.update|stripe\.subscriptions\.create|stripe\.invoices\.pay|stripe\.refunds\.create|organization_module_entitlements/);
});
test('manager must have a verified company role, same quote and signed predecessor',()=>{
 const s=read('lib/enterprise-qa-v2-seat-actions-server.ts');
 assert.match(s,/requireCustomerQuoteManager\(args\.organizationId\)/);
 assert.match(s,/ctx\.user\.id!==args\.actorId/);
 assert.match(s,/readCustomerQuote\(args\.organizationId,args\.quoteId\)/);
 assert.match(s,/enterprise_modular_qa_seat_amendment_invoices/);
 assert.match(s,/enterprise_modular_test_paid_terms/);
 assert.match(s,/enterprise_modular_qa_seat_v2_receipts/);
 assert.match(s,/first\.length!==1/);
 assert.match(s,/annual\.length!==1/);
 assert.match(s,/chain\.length>25/);
 assert.match(s,/row\.predecessor_invoice_id!==previousInvoice/);
 assert.match(s,/row\.old_seats!==previousSeats/);
 assert.match(s,/paidAt<=previousPaidAt/);
 assert.match(s,/eventIds\.has\(row\.stripe_event_id\)/);
 assert.match(s,/invoiceIds\.has\(row\.stripe_invoice_id\)/);
 assert.match(s,/amountPaid!==amountDue/);
 assert.match(s,/Date\.parse\(term\.paid_through\)===?Date\.parse\(v1\.paid_through\)|Date\.parse\(term\.paid_through\)!==Date\.parse\(v1\.paid_through\)/);
 assert.match(s,/item\.quantity!==oldSeats/);
 assert.match(s,/sub\.pending_update!==null/);
 assert.match(s,/stripe\.subscriptions\.retrieve\(v1\.stripe_subscription_id\)/);
 assert.match(s,/stripe\.checkout\.sessions\.retrieve\(term\.checkout_session_id\)/);
 assert.match(s,/stripe\.invoices\.createPreview\(/);
 assert.match(s,/preview\.amount_due>args\.maximumCents/);
 assert.match(s,/admin\.rpc\('enterprise_qa_seat_v2_submit'/);
 assert.match(s,/p_manager:args\.actorId/);
 assert.match(s,/p_predecessor_invoice:predecessorInvoice/);
 assert.match(s,/verifiedRequest\(data,args\.requestId,sequence\)/);
});
test('owner review is distinct and bound to verified founder session',()=>{
 const s=read('lib/enterprise-qa-v2-seat-actions-server.ts');
 assert.match(s,/reviewOwnerDetail\(args\.quoteId\)/);
 assert.match(s,/detail\.quote\.organizationId!==args\.organizationId/);
 assert.match(s,/detail\.amountVerified/);
 assert.match(s,/row\.consent_by===args\.actorId/);
 assert.match(s,/row\.stripe_livemode!==false/);
 assert.match(s,/row\.quote_revision!==detail\.quote\.revision/);
 assert.match(s,/admin\.rpc\('enterprise_qa_seat_v2_decide'/);
 assert.match(s,/p_owner:args\.actorId/);
 assert.match(s,/verifiedDecision\(data,args\.requestId,args\.decision\)/);
});
test('both QA routes require verified email, bounded form, CSRF, exact confirmation and limits',()=>{
 for(const segment of ['test-seat-v2-request','owner-seat-v2-review']){
  const s=read('app/api/enterprise-modular/'+segment+'/route.ts');
  assert.match(s,/trustedWorkspaceMutation\(req\)/,segment);
  assert.match(s,/getServerUser\(\)/,segment);
  assert.match(s,/user\.email_confirmed_at/,segment);
  assert.match(s,/boundedForm\(req,4096\)/,segment);
  assert.match(s,/form\.getAll\(k\)\.length>1/,segment);
  assert.match(s,/consumeRateLimit\(/,segment);
  assert.match(s,/Cache-Control.*private, no-store/,segment);
  assert.match(s,/createsCharge:false/,segment);
  assert.match(s,/grantsEntitlements:false/,segment);
  assert.doesNotMatch(s,/stripe\.subscriptions\.update|stripe\.invoices\.pay|refunds\.create/);
 }
 const manager=read('app/api/enterprise-modular/test-seat-v2-request/route.ts');
 assert.match(manager,/I_CONFIRM_QA_V2_SEAT_REVIEW_NO_BILLING/);
 assert.match(manager,/maximum_cents/);
 assert.doesNotMatch(manager,/form\.get\('stripe_subscription_id'\)|form\.get\('stripe_price_id'\)/);
 const owner=read('app/api/enterprise-modular/owner-seat-v2-review/route.ts');
 assert.match(owner,/I_CONFIRM_QA_V2_OWNER_REVIEW_NO_BILLING/);
 assert.match(owner,/\['approve_for_qa_review','reject'\]/);
 assert.match(owner,/reason\.trim\(\)\.length<10/);
});
test('database denies unreviewed payment and does not expose signed receipt INSERT',()=>{
 const ddl=read('docs/commercial/sql/ENTERPRISE_QA_SEAT_V2_SEQUENTIAL_RESERVATIONS_QA_ONLY_20261106.sql');
 const workflows=read('docs/commercial/sql/ENTERPRISE_QA_SEAT_V2_SUBMIT_REVIEW_QA_ONLY_20261106.sql');
 assert.match(ddl,/GRANT SELECT ON public\.enterprise_modular_qa_seat_v2_receipts TO service_role/);
 assert.doesNotMatch(workflows,/GRANT INSERT ON public\.enterprise_modular_qa_seat_v2_receipts/);
 assert.match(workflows,/SECURITY INVOKER/);
 assert.match(workflows,/QA_SEAT_V2_PREDECESSOR_NOT_SIGNED/);
 assert.match(workflows,/'mayCallStripe',false/);
 assert.match(ddl,/'mayCallStripe',false/);
 const runner=read('scripts/enterprise-modular-offline-check.mjs');
 assert.match(runner,/enterprise-modular-qa-v2-authenticated-routes\.test\.mjs/);
});
