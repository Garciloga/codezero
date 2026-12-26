import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {
 requireEnterpriseQaSeatRequest,reviewEnterpriseQaSeatRequest
} from '../lib/enterprise-qa-seat-request-policy.ts';

const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const now=Date.parse('2026-11-05T12:00:00Z');
const paidThrough=Date.parse('2027-11-05T12:00:00Z');
const org='acf32d45-21be-4ad9-9a82-906d2d2d6048';
const quote='dac91a37-5e70-4a9d-94d4-d282cf2c4d84';
const manager='fa949682-510b-4fd9-8435-dc3a2890dc21';
const owner='e649da16-4b2e-4486-8a88-a8e69cb6ddef';
const increase={
 organizationId:org,quoteId:quote,quoteRevision:4,
 subscriptionId:'sub_Annual12',priceId:'price_Base15',
 currentSeats:5,requestedSeats:8,currentPaidThroughEpochMs:paidThrough,
 providerEstimateCents:2500,kind:'increase',consentedBy:manager
};
const validate=(request=increase,more={})=>requireEnterpriseQaSeatRequest({
 request,nowEpochMs:now,paidPeriodVerified:true,
 customerConsentConfirmed:true,...more
});
const approve=(request=increase,reviewer={})=>reviewEnterpriseQaSeatRequest({
 request,reviewer:{actorId:owner,isVerifiedPlatformOwner:true,
  reason:null,decision:'approve_for_qa_review',...reviewer}
});

test('QA paid annual term and explicit manager consent are required for request',()=>{
 assert.deepEqual(validate(),increase);
 assert.throws(()=>validate(increase,{paidPeriodVerified:false}),
  /SEAT_CHANGE_REQUEST_VERIFIED_PAID_PERIOD_REQUIRED/);
 assert.throws(()=>validate(increase,{customerConsentConfirmed:false}),
  /SEAT_CHANGE_REQUEST_CUSTOMER_CONSENT_REQUIRED/);
 assert.throws(()=>validate({...increase,currentPaidThroughEpochMs:now}),
  /SEAT_CHANGE_REQUEST_INVALID/);
});
test('invalid seats and manipulated tenant/provider identifiers fail closed',()=>{
 for(const request of [
  {...increase,organizationId:'another-tenant'},
  {...increase,quoteId:'123'},
  {...increase,consentedBy:'fake'},
  {...increase,subscriptionId:'sub_live_invalid!'},
  {...increase,priceId:'price_invalid!'},
  {...increase,requestedSeats:4},
  {...increase,requestedSeats:100001},
  {...increase,quoteRevision:0}
 ])assert.throws(()=>validate(request),/SEAT_CHANGE_REQUEST_INVALID/);
});
test('an actual seat change is mandatory; no-op or inverted direction rejected',()=>{
 assert.throws(()=>validate({...increase,requestedSeats:5}),
  /SEAT_CHANGE_REQUEST_KIND_MISMATCH/);
 assert.throws(()=>validate({...increase,requestedSeats:4,kind:'decrease'}),
  /SEAT_CHANGE_REQUEST_INVALID/);
 assert.throws(()=>validate({...increase,requestedSeats:7,kind:'decrease'}),
  /SEAT_CHANGE_REQUEST_KIND_MISMATCH/);
});
test('increases require verified integer Stripe TEST amount, no automatic charge',()=>{
 for(const providerEstimateCents of [null,-1,NaN,Infinity,0.5])
  assert.throws(()=>validate({...increase,providerEstimateCents}),
   /SEAT_CHANGE_REQUEST_PROVIDER_QUOTE_REQUIRED/);
 assert.equal(validate({...increase,providerEstimateCents:0}).providerEstimateCents,0);
});
test('reductions never imply an instant refund or additional charge',()=>{
 const decrease={...increase,currentSeats:8,requestedSeats:5,
  kind:'decrease',providerEstimateCents:null};
 assert.deepEqual(validate(decrease),decrease);
 assert.throws(()=>validate({...decrease,providerEstimateCents:0}),
  /SEAT_CHANGE_REQUEST_UNEXPECTED_PRORATION/);
 const approval=approve(decrease);
 assert.equal(approval.needsPaidAmendmentConfirmation,false);
 assert.equal(approval.chargesCustomer,false);
 assert.equal(approval.canApply,false);
});
test('verified founder may only acknowledge QA review, never apply a contract',()=>{
 const reviewed=approve();
 assert.equal(reviewed.status,'approved_for_qa_review');
 assert.equal(reviewed.needsPaidAmendmentConfirmation,true);
 assert.deepEqual([reviewed.canApply,reviewed.chargesCustomer,
  reviewed.grantsEntitlements,reviewed.changesLegacyContract],
 [false,false,false,false]);
});
test('a manager, impersonated owner or identical actor cannot approve',()=>{
 assert.throws(()=>approve(increase,{actorId:manager}),
  /SEAT_CHANGE_REVIEW_OWNER_REQUIRED/);
 assert.throws(()=>approve(increase,{isVerifiedPlatformOwner:false}),
  /SEAT_CHANGE_REVIEW_OWNER_REQUIRED/);
 assert.throws(()=>approve(increase,{actorId:'not-a-uuid'}),
  /SEAT_CHANGE_REVIEW_OWNER_REQUIRED/);
});
test('reject with reason is immutable, owner identity required and reason bounded',()=>{
 const rejected=approve(increase,{
  decision:'reject',reason:'Importe sujeto a nueva revisión.'
 });
 assert.equal(rejected.status,'rejected');
 assert.equal(rejected.reason,'Importe sujeto a nueva revisión.');
 assert.equal(rejected.canApply,false);
 for(const reason of ['corto',null,'x'.repeat(501),'Motivo\nprohibido y mutable'])
  assert.throws(()=>approve(increase,{decision:'reject',reason}),
   /SEAT_CHANGE_REVIEW_REJECTION_REASON_REQUIRED/);
 assert.throws(()=>approve(increase,{reason:'Intento de cobro'}),
  /SEAT_CHANGE_REVIEW_UNEXPECTED_REASON/);
});
test('SQL proposal is QA-only, append-only, tenant-aware, idempotent and no payment path',()=>{
 const sql=read('docs/commercial/sql/ENTERPRISE_QA_SEAT_CHANGE_REQUESTS_REVIEW_ONLY_20261105.sql');
 assert.match(sql,/REVIEW ONLY \/ QA ONLY/);
 assert.match(sql,/enterprise_modular_qa_seat_change_requests/);
 assert.match(sql,/enterprise_modular_qa_seat_change_reviews/);
 assert.match(sql,/ENABLE ROW LEVEL SECURITY/g);
 assert.match(sql,/REVOKE ALL ON public.enterprise_modular_qa_seat_change_requests/);
 assert.match(sql,/GRANT SELECT,INSERT ON public.enterprise_modular_qa_seat_change_reviews TO service_role/);
 assert.match(sql,/SECURITY INVOKER SET search_path=''/g);
 assert.match(sql,/CREATE TRIGGER qa_seat_change_requests_append_only/);
 assert.match(sql,/CREATE TRIGGER qa_seat_change_reviews_append_only/);
 assert.match(sql,/FOREIGN KEY \(request_id,organization_id\)/);
 assert.match(sql,/pg_advisory_xact_lock/);
 assert.match(sql,/QA_SEAT_CHANGE_IDEMPOTENCY_CONFLICT/);
 assert.match(sql,/QA_SEAT_CHANGE_CURRENT_PAID_TERM_REQUIRED/);
 assert.match(sql,/QA_SEAT_CHANGE_QUOTE_STALE/);
 assert.match(sql,/d\.request_id IS NULL/);
 assert.match(sql,/platform_internal_organizations/);
 assert.match(sql,/organization_memberships/);
 assert.doesNotMatch(sql,/organization_module_entitlements|commercial_apply_stripe_item|stripe\.subscriptions|refunds\.create/i);
});
test('QA routes, authorization, data isolation and consent require explicit flags',()=>{
 const service=read('lib/enterprise-qa-seat-request-server.ts');
 const requestRoute=read('app/api/enterprise-modular/test-seat-request/route.ts');
 const reviewRoute=read('app/api/enterprise-modular/owner-seat-review/route.ts');
 const ownerPage=read('app/admin/direccion/cotizaciones/[quoteId]/page.tsx');
 const customerPage=read('app/teams/[organizationId]/cotizador-modular/page.tsx');
 const ui=read('app/teams/[organizationId]/cotizador-modular/test-seat-preview-controls.tsx');
 assert.match(service,/workspaceSandboxEnabled\(env\)/);
 assert.match(service,/GARCILOGA_ENTERPRISE_QA_SEAT_REQUEST_SCHEMA_VERIFIED==='1'/);
 assert.match(service,/GARCILOGA_ENTERPRISE_QA_SEAT_REQUEST_WRITES==='1'/);
 assert.match(service,/GARCILOGA_ENTERPRISE_QA_SEAT_OWNER_REVIEW==='1'/);
 assert.match(service,/reviewOwnerDetail\(args\.quoteId\)/);
 assert.match(service,/previewEnterpriseTestSeatChange\(/);
 assert.match(service,/requireEnterpriseQaSeatRequest\(/);
 assert.match(service,/\.eq\('request_id',args\.requestId\)\.eq\('organization_id',args\.organizationId\)/);
 assert.match(service,/\.rpc\('enterprise_qa_seat_change_submit'/);
 assert.match(service,/\.rpc\('enterprise_qa_seat_change_decide'/);
 for(const route of [requestRoute,reviewRoute]){
  assert.match(route,/trustedWorkspaceMutation\(req\)/);
  assert.match(route,/email_confirmed_at/);
  assert.match(route,/boundedForm\(req,4096\)/);
  assert.match(route,/consumeRateLimit\(/);
  assert.match(route,/no-store/);
 }
 assert.match(requestRoute,/I_CONFIRM_QA_SEAT_CHANGE_REVIEW_ONLY/);
 assert.match(reviewRoute,/I_CONFIRM_QA_REVIEW_NOT_BILLING/);
 assert.match(customerPage,/qaSeatRequestsEnabled=\{enterpriseQaSeatRequestsEnabled\(\)\}/);
 assert.match(ownerPage,/readEnterpriseQaOwnerSeatRequests/);
 assert.match(ownerPage,/EnterpriseQaSeatOwnerReviewControls/);
 assert.match(ui,/attempt\.current/);
 assert.match(ui,/canApply!==false/);
 assert.doesNotMatch(service,/subscriptions\.update\(|refunds\.create\(|organization_module_entitlements|STRIPE_SECRET_KEY\b/);
});
