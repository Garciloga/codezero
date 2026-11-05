import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {reconcileEnterpriseModularRights} from '../lib/enterprise-modular-contract-reconciliation.ts';
import {inspectEnterpriseActivationPreflight} from '../lib/enterprise-modular-activation-readiness.ts';
import {
 previewEnterpriseSeatAmendment,reviewEnterpriseRefund
} from '../lib/enterprise-modular-contract-amendments.ts';

const org='22222222-2222-4222-8222-222222222222';
const now=Date.parse('2026-11-05T12:00:00Z');
const request={
 base:'enterprise',bundle:'complete',seats:5,modules:[]
};
const entitlement={
 entitlementKey:'time_tracking',active:true,
 validUntilEpochMs:Date.parse('2027-01-01T12:00:00Z'),
 seats:8,sources:['contract']
};
const term={
 organizationId:org,stripeSubscriptionId:'sub_TESTOnly00001',
 seatCount:8,paidThroughEpochMs:Date.parse('2027-11-01T12:00:00Z'),
 renewalAtEpochMs:Date.parse('2027-11-01T12:00:00Z'),
 currency:'mxn',billedInterval:'year'
};
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');

test('existing company entitlements survive modular reconciliation',()=>{
 const plan=reconcileEnterpriseModularRights({
  organizationId:org,request,existingRights:[entitlement],nowEpochMs:now
 });
 assert.equal(plan.seats,5);
 assert.equal(plan.annualPretaxCents,480000);
 assert.deepEqual(plan.preservedEntitlements,['time_tracking']);
 assert.equal(plan.canActivate,false);
 assert.equal(plan.writesEntitlements,false);
 assert.equal(plan.changesLegacyContract,false);
 assert.ok(plan.candidates.some(x=>x.sourceModule==='workforce_pro'&&x.existingCatalogKey==='time_tracking'));
 assert.ok(plan.missingCommercialMappings.includes('nara_copilot'));
 assert.ok(plan.missingCommercialMappings.includes('finance_pro'));
});
test('base Essential / Growth quotes without addons have an explicit noncertified base',()=>{
 for(const base of ['essential','growth']){
  const plan=reconcileEnterpriseModularRights({
   organizationId:org,request:{base,seats:5},existingRights:[],nowEpochMs:now
  });
  assert.equal(plan.candidates.length,1);
  assert.equal(plan.candidates[0].existingCatalogKey,null);
  assert.ok(plan.blockers.includes('MAPPING_UNCERTIFIED:base'));
  assert.equal(plan.canActivate,false);
  const readiness=inspectEnterpriseActivationPreflight({
   base,moduleKeys:[],hasVerifiedLivePayment:false,fiscalPolicyApproved:false,
   legacyMigrationReviewed:false,productionCatalogCertified:false
  });
  assert.equal(readiness.readyForEntitlements,false);
  assert.ok(readiness.blockers.includes('BASE_PLAN_NOT_CERTIFIED:'+base));
 }
});
test('invalid tenant, duplicate rights and invalid temporal evidence are rejected',()=>{
 assert.throws(()=>reconcileEnterpriseModularRights({
  organizationId:'invalid',request,existingRights:[],nowEpochMs:now
 }),/RECONCILIATION_INVALID_ORG/);
 assert.throws(()=>reconcileEnterpriseModularRights({
  organizationId:org,request,existingRights:[entitlement,entitlement],nowEpochMs:now
 }),/RECONCILIATION_EXISTING_RIGHTS_INVALID/);
 assert.throws(()=>reconcileEnterpriseModularRights({
  organizationId:org,request,existingRights:[{...entitlement,validUntilEpochMs:NaN}],nowEpochMs:now
 }),/RECONCILIATION_EXISTING_RIGHTS_INVALID/);
});
test('an increase requires Stripe proration preview plus customer and owner consent',()=>{
 const p=previewEnterpriseSeatAmendment({term,targetSeatCount:12,nowEpochMs:now});
 assert.equal(p.kind,'increase');
 assert.equal(p.effectiveAt,'after_stripe_paid_confirmation');
 assert.equal(p.prorationCents,null);
 assert.equal(p.requireStripeProrationPreview,true);
 assert.equal(p.requireOwnerApproval,true);
 assert.equal(p.requireCustomerConsent,true);
 assert.equal(p.autoApplies,false);
});
test('reducing paid seats waits until term end; never automatically refunds',()=>{
 const p=previewEnterpriseSeatAmendment({term,targetSeatCount:5,nowEpochMs:now});
 assert.equal(p.kind,'decrease');
 assert.equal(p.effectiveAt,'period_end');
 assert.equal(p.requireStripeProrationPreview,false);
 assert.equal(p.permitRefundAutomatically,false);
 assert.equal(p.autoApplies,false);
 assert.throws(()=>previewEnterpriseSeatAmendment({
  term,targetSeatCount:4,nowEpochMs:now
 }),/AMENDMENT_INVALID_SEATS/);
});
test('expired and unverified subscriptions cannot be amended',()=>{
 assert.throws(()=>previewEnterpriseSeatAmendment({
  term:{...term,paidThroughEpochMs:now-1},
  targetSeatCount:9,nowEpochMs:now
 }),/INVALID_VERIFIED_ANNUAL_TERM/);
});
test('refund review is never an automatic transfer, even with owner approval',()=>{
 const r=reviewEnterpriseRefund({
  invoiceId:'in_TEST01',invoicePaid:true,
  originalChargeCents:480000,requestedRefundCents:10000,
  subscriptionOwnedByOrganization:true,ownerApproved:true,disputeOpen:false
 });
 assert.equal(r.eligibleForManualReview,true);
 assert.equal(r.estimatedRefundCents,null);
 assert.equal(r.canAutomaticallyRefund,false);
 assert.equal(r.touchesLiveBilling,false);
 for(const fields of [
  {ownerApproved:false},{subscriptionOwnedByOrganization:false},
  {requestedRefundCents:480001},{disputeOpen:true}
 ]){
  const invalid=reviewEnterpriseRefund({
   invoiceId:'in_TEST01',invoicePaid:true,
   originalChargeCents:480000,requestedRefundCents:10000,
   subscriptionOwnedByOrganization:true,ownerApproved:true,disputeOpen:false,...fields
  });
  assert.equal(invalid.eligibleForManualReview,false);
 }
});
test('owner-only read model scopes all queries to validated quote tenant',()=>{
 const server=read('lib/enterprise-modular-owner-contract-review-server.ts');
 const page=read('app/admin/direccion/cotizaciones/[quoteId]/page.tsx');
 assert.match(server,/reviewOwnerDetail\(quoteId\)/);
 assert.match(server,/auditEnterpriseLegacyBilling\(organizationId\)/);
 assert.match(server,/requiresLegacyReview:legacy.requiresOwnerReview/);
 assert.match(page,/reconciliation.requiresLegacyReview/);
 assert.match(server,/detail\.amountVerified/);
 assert.match(server,/\.eq\('organization_id',organizationId\)/);
 assert.match(server,/\.limit\(101\)/);
 assert.match(page,/readEnterpriseOwnerContractReconciliation\(quoteId\)/);
 assert.match(page,/Derechos vigentes a conservar/);
 assert.doesNotMatch(server,/\.upsert\(|\.insert\(|\.update\(/);
});
