import test from 'node:test';
import assert from 'node:assert/strict';
import {createQuoteDraft,transitionQuote,ENTERPRISE_QUOTE_TTL_MS} from '../lib/enterprise-quote-lifecycle-proposal.ts';
const org='11111111-1111-4111-8111-111111111111';
const other='22222222-2222-4222-8222-222222222222';
const quoteId='33333333-3333-4333-8333-333333333333';
const manager={userId:'44444444-4444-4444-8444-444444444444',organizationId:org,role:'company_manager',verifiedByServer:true};
const owner={userId:'55555555-5555-4555-8555-555555555555',organizationId:null,role:'platform_owner',verifiedByServer:true};
const request={base:'enterprise',seats:5,bundle:'complete'};
const start=10000;
const create=()=>createQuoteDraft({quoteId,organizationId:org,request,actor:manager,nowEpochMs:start});
const step=(current,action,actor=manager,nowEpochMs=start+100)=>transitionQuote({current,expectedRevision:current.revision,actor,action,nowEpochMs});

test('draft remains independent from payment and has 14-day expiration',()=>{
 const q=create();
 assert.equal(q.state,'draft');
 assert.equal(q.quote.annualPrepayCents,480000);
 assert.equal(q.expiresAtEpochMs-start,ENTERPRISE_QUOTE_TTL_MS);
 assert.equal(q.quote.grantsEntitlements,false);
 assert.equal(q.revision,1);
});
test('submitted quotation needs verified company consent before platform owner can approve',()=>{
 const draft=create();
 assert.throws(()=>step(draft,{kind:'approve'},owner),/UNSUBMITTED_OR_UNCONSENTED_QUOTE/);
 const submitted=step(draft,{kind:'submit',customerConsent:true});
 assert.equal(draft.state,'draft');
 assert.equal(submitted.state,'submitted');
 assert.equal(submitted.customerConsentBy,manager.userId);
 assert.throws(()=>step(submitted,{kind:'approve'},manager),/ACTOR_NOT_AUTHORIZED/);
 const approved=step(submitted,{kind:'approve'},owner,start+200);
 assert.equal(approved.state,'owner_approved');
 assert.equal(approved.ownerApprovedBy,owner.userId);
 assert.equal(approved.quote.grantsEntitlements,false);
 assert.throws(()=>step(approved,{kind:'approve'},owner,start+300),/UNSUBMITTED_OR_UNCONSENTED_QUOTE/);
});
test('a revised quote needs renewed consent and optimistic revision check',()=>{
 const draft=create();
 const changed=step(draft,{kind:'revise',request:{...request,seats:8}});
 assert.equal(changed.revision,2);
 assert.equal(changed.quote.annualPrepayCents,768000);
 assert.equal(changed.customerConsentBy,null);
 assert.throws(()=>transitionQuote({current:changed,expectedRevision:1,actor:manager,action:{kind:'submit',customerConsent:true},nowEpochMs:start+200}),/QUOTE_REVISION_CONFLICT/);
 assert.equal(step(changed,{kind:'submit',customerConsent:true},manager,start+200).state,'submitted');
});
test('other tenant cannot submit or revise company quote',()=>{
 const attacker={...manager,organizationId:other};
 assert.throws(()=>createQuoteDraft({quoteId,organizationId:org,request,actor:attacker,nowEpochMs:start}),/ACTOR_TENANT_MISMATCH/);
 assert.throws(()=>step(create(),{kind:'submit',customerConsent:true},attacker),/ACTOR_TENANT_MISMATCH/);
});
test('quote expiration and rejection are fail closed',()=>{
 const submitted=step(create(),{kind:'submit',customerConsent:true});
 const rejected=step(submitted,{kind:'reject',reason:'Condiciones por revisar antes de cotizar'},owner,start+200);
 assert.equal(rejected.state,'rejected');
 assert.throws(()=>step(rejected,{kind:'approve'},owner,start+300),/UNSUBMITTED_OR_UNCONSENTED_QUOTE/);
 const expiration=start+ENTERPRISE_QUOTE_TTL_MS;
 assert.throws(()=>step(submitted,{kind:'approve'},owner,expiration),/QUOTE_EXPIRED/);
 assert.equal(step(submitted,{kind:'expire'},owner,expiration).state,'expired');
 assert.throws(()=>step(submitted,{kind:'expire'},owner,expiration-1),/QUOTE_NOT_EXPIRED/);
});
test('actor must be verified and quote data cannot be tampered',()=>{
 const draft=create();
 assert.throws(()=>step(draft,{kind:'submit',customerConsent:true},{...manager,verifiedByServer:false}),/ACTOR_NOT_AUTHORIZED/);
 assert.throws(()=>step({...draft,quote:{...draft.quote,annualPrepayCents:1}},{kind:'submit',customerConsent:true}),/STALE_OR_TAMPERED_QUOTE/);
});

test('equal amount with manipulated module set must not be approved',()=>{
 const original=create();
 const changed={...original,quote:{...original.quote,moduleKeys:['nara_copilot']}};
 assert.throws(()=>step(changed,{kind:'submit',customerConsent:true}),/STALE_OR_TAMPERED_QUOTE/);
 const wrongBundle={...original,quote:{...original.quote,bundle:'workforce'}};
 assert.throws(()=>step(wrongBundle,{kind:'submit',customerConsent:true}),/STALE_OR_TAMPERED_QUOTE/);
});

test('rejection requires auditable reason without control characters',()=>{
 const submitted=step(create(),{kind:'submit',customerConsent:true});
 assert.throws(()=>step(submitted,{kind:'reject',reason:'corto'},owner,start+200),/REJECTION_REASON_REQUIRED/);
 assert.throws(()=>step(submitted,{kind:'reject',reason:'Motivo'+String.fromCharCode(10)+'incorrecto'},owner,start+200),/REJECTION_REASON_REQUIRED/);
 const rejected=step(submitted,{kind:'reject',reason:'Presupuesto pendiente de autorización'},owner,start+200);
 assert.equal(rejected.decisionReason,'Presupuesto pendiente de autorización');
 assert.equal(rejected.quote.grantsEntitlements,false);
});
