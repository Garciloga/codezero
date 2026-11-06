import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {assessEnterpriseQaLifecycle}
 from '../lib/enterprise-qa-test-lifecycle-certification.ts';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const organizationId='acf32d45-21be-4ad9-9a82-906d2d2d6048';
const quoteId='dac91a37-5e70-4a9d-94d4-d282cf2c4d84';
const requestId='3ee1c287-6a4e-4e29-b952-d7b67361c136';
const nowEpochMs=Date.parse('2027-11-06T12:00:00Z');
const annualInvoice='in_InitialAnnual1';
const subscriptionId='sub_AnnualFixture1';
const paidTerms=[{
 invoiceId:annualInvoice,subscriptionId,quoteRevision:4,
 organizationId,quoteId,
 kind:'paid_test',seats:5,pretaxCents:480000,
 taxCents:76800,totalCents:556800,paidThrough:'2027-11-05T12:00:00Z'
}];
const requests=[{
 requestId,organizationId,quoteId,quoteRevision:4,subscriptionId,
 oldSeats:5,requestedSeats:8,direction:'increase',
 paidThrough:'2027-11-05T12:00:00Z',
 status:'approved_for_qa_review'
}];
const amendments=[{
 requestId,organizationId,quoteId,quoteRevision:4,
 subscriptionId,annualInvoiceId:annualInvoice,invoiceId:'in_Upgrade1',
 oldSeats:5,requestedSeats:8,paidAt:'2027-03-20T12:00:00Z',
 amountDueCents:42000,amountPaidCents:42000
}];
const signedRenewal={
 state:'paid_renewal_recorded_test',originalSeats:5,updatedSeats:8,
 requestId,invoiceId:'in_NewAnnual2'
};
const base={
 organizationId,quoteId,quoteRevision:4,ownerApproved:true,amountVerified:true,
 nowEpochMs,paidTerms,requests,amendments,signedRenewal,
 hasAllReadPermissions:true,anyReadError:false,inventoryTruncated:false
};
const inspect=overrides=>assessEnterpriseQaLifecycle({...base,...overrides});
test('six independent TEST stages must be linked to one company and one quote',()=>{
 const r=inspect({});
 assert.equal(r.status,'qa_chain_observed');
 assert.equal(r.completed,6);
 assert.equal(r.total,6);
 assert.equal(r.verifiedPercent,100);
 assert.deepEqual(r.stages.map(s=>s.verified),[true,true,true,true,true,true]);
 for(const field of ['canChargeLive','grantsEntitlements','certifiesProduction'])
  assert.equal(r[field],false,field);
});
test('an expired original term is valid historical signed evidence after next annual renewal',()=>{
 assert.ok(Date.parse(paidTerms[0].paidThrough)<nowEpochMs);
 assert.equal(inspect({}).completed,6);
});
test('annual price or Checkout alone cannot certify paid evidence',()=>{
 const r=inspect({paidTerms:[],requests:[],amendments:[],signedRenewal:null});
 assert.equal(r.completed,1);
 assert.equal(r.verifiedPercent,16);
 assert.equal(r.status,'in_progress');
 assert.equal(r.stages[1].verified,false);
});
test('a legitimately renewed annual term can support a subsequent TEST seat increase',()=>{
 const r=inspect({paidTerms:[{...paidTerms[0],kind:'renewal_paid_test'}]});
 assert.equal(r.status,'qa_chain_observed');
 assert.equal(r.completed,6);
 assert.equal(r.certifiesProduction,false);
});
test('cannot claim signed paid annual from another company or quote',()=>{
 for(const field of ['organizationId','quoteId']){
  const changed={...paidTerms[0],[field]:field==='organizationId'?
   'acf32d45-21be-4ad9-9a82-906d2d2d6049':
   'dac91a37-5e70-4a9d-94d4-d282cf2c4d85'};
  const r=inspect({paidTerms:[changed]});
  assert.equal(r.completed,1,field);
  assert.equal(r.stages[1].verified,false);
 }
});
test('a paid annual from another term cannot be attached to an unrelated request',()=>{
 const row={...paidTerms[0],paidThrough:'2028-11-05T12:00:00Z'};
 const r=inspect({paidTerms:[row]});
 assert.equal(r.completed,2);
 assert.equal(r.stages[2].verified,false);
 assert.equal(r.stages[4].verified,false);
});
test('annual ledger from an older quote revision cannot certify current contract',()=>{
 const r=inspect({paidTerms:[{...paidTerms[0],quoteRevision:3}]});
 assert.equal(r.completed,1);
 assert.equal(r.stages[1].verified,false);
});
test('cross-tenant or other-quote requests cannot combine with this paid annual',()=>{
 for(const field of ['organizationId','quoteId']){
  const changed={...requests[0],[field]:
   field==='organizationId'?
    'acf32d45-21be-4ad9-9a82-906d2d2d6049':
    'dac91a37-5e70-4a9d-94d4-d282cf2c4d85'};
  const r=inspect({requests:[changed]});
  assert.equal(r.completed,2,field);
  assert.equal(r.stages[2].verified,false);
 }
});
test('non-approved seat request cannot pass founder approval',()=>{
 const r=inspect({requests:[{...requests[0],status:'submitted'}]});
 assert.equal(r.completed,3);
 assert.equal(r.stages[3].verified,false);
});
test('paid amendment must be for same request, company and annual invoice',()=>{
 for(const changed of [
  {requestId:'3ee1c287-6a4e-4e29-b952-d7b67361c135'},
  {organizationId:'acf32d45-21be-4ad9-9a82-906d2d2d6049'},
  {annualInvoiceId:'in_OtherOriginal'},
  {subscriptionId:'sub_Other'},
  {amountPaidCents:41999},{invoiceId:annualInvoice},
  {requestedSeats:9},{paidAt:'not-a-date'}
 ]){
  const r=inspect({amendments:[{...amendments[0],...changed}]});
  assert.equal(r.completed,4,JSON.stringify(changed));
  assert.equal(r.stages[4].verified,false);
 }
});
test('paid Stripe renewal without its independent signed ledger is not stage six',()=>{
 const r=inspect({signedRenewal:{...signedRenewal,
  state:'paid_renewal_requires_signed_ledger'}});
 assert.equal(r.completed,5);
 assert.equal(r.stages[5].verified,false);
});
test('a signed renewal cannot be borrowed from a second seat request',()=>{
 for(const changed of [
  {requestId:'3ee1c287-6a4e-4e29-b952-d7b67361c135'},
  {originalSeats:6},{updatedSeats:7},
  {invoiceId:amendments[0].invoiceId},
  {invoiceId:annualInvoice}
 ]){
  const r=inspect({signedRenewal:{...signedRenewal,...changed}});
  assert.equal(r.completed,5,JSON.stringify(changed));
 }
});
test('missing authorization, truncated data or a failed read never certifies',()=>{
 for(const bad of [
  {hasAllReadPermissions:false},{anyReadError:true},
  {inventoryTruncated:true},{paidTerms:[],hasAllReadPermissions:false}
 ]){
  const r=inspect(bad);
  assert.equal(r.status,'evidence_incomplete');
  assert.equal(r.completed,0);
  assert.equal(r.verifiedPercent,0);
  assert.ok(r.stages.every(s=>!s.verified));
 }
});
test('no quote approval means no transferable QA certification',()=>{
 const r=inspect({ownerApproved:false});
 assert.equal(r.completed,0);
 assert.equal(r.status,'not_started');
});
test('invalid scope cannot leak a QA report',()=>{
 for(const bad of [
  {organizationId:'other'}, {quoteId:'other'},
  {quoteRevision:0}, {nowEpochMs:NaN}
 ])assert.throws(()=>inspect(bad),/QA_LIFECYCLE_SCOPE_INVALID/);
});
test('owner dossier shows a read-only and exact-revision certification ladder',()=>{
 const policy=read('lib/enterprise-qa-test-lifecycle-certification.ts');
 const owner=read('app/admin/direccion/cotizaciones/[quoteId]/page.tsx');
 const paid=read('lib/enterprise-test-owner-evidence-server.ts');
 const runner=read('scripts/enterprise-modular-offline-check.mjs');
 assert.match(policy,/t\.quoteRevision===args\.quoteRevision/);
 assert.match(policy,/t\.organizationId===args\.organizationId/);
 assert.match(policy,/t\.quoteId===args\.quoteId/);
 assert.match(policy,/r\.organizationId===args\.organizationId/);
 assert.match(policy,/r\.quoteId===args\.quoteId/);
 assert.match(policy,/a\.annualInvoiceId/);
 assert.doesNotMatch(policy,/stripe\.subscriptions\.update|\.insert\(|\.upsert\(|\.delete\(|organization_module_entitlements/);
 assert.match(owner,/assessEnterpriseQaLifecycle\(/);
 assert.match(owner,/hasAllReadPermissions:paidTermsEnabled&&qaSeatReviewEnabled/);
 assert.match(owner,/qaSeatAmendmentEvidenceEnabled&&qaPostAmendmentRenewalEnabled/);
 assert.match(owner,/paidTerms\?\.truncated===true/);
 assert.match(owner,/Certificaci[oó]n QA · Recorrido empresarial modular/);
 assert.match(owner,/quoteRevision:t\.quoteRevision/);
 assert.match(owner,/organizationId:t\.organizationId,quoteId:t\.quoteId/);
 assert.match(paid,/quoteRevision:x\.quote_revision/);
 assert.match(runner,/enterprise-modular-qa-test-lifecycle-certification\.test\.mjs/);
});
