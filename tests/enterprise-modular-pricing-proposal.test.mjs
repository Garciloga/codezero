import test from 'node:test';
import assert from 'node:assert/strict';
import {quoteEnterpriseProposal,ENTERPRISE_PROPOSAL_STATUS} from '../lib/enterprise-modular-pricing-proposal.ts';

test('enterprise base annual min five seats, without tax',()=>{
 const q=quoteEnterpriseProposal({seats:5,base:'enterprise'});
 assert.equal(q.monthlyPerSeatCents,4000);
 assert.equal(q.monthlyEquivalentCents,20000);
 assert.equal(q.annualPrepayCents,240000);
 assert.equal(q.status,ENTERPRISE_PROPOSAL_STATUS);
 assert.equal(q.grantsEntitlements,false);
 assert.equal(q.requiresOwnerApproval,true);
});
test('complete bundle caps annualized seats at 80 MXN and deduplicates modules',()=>{
 const q=quoteEnterpriseProposal({seats:7,base:'enterprise',bundle:'complete',modules:['nara_copilot','finance_pro']});
 assert.equal(q.monthlyPerSeatCents,8000);
 assert.equal(q.annualPrepayCents,672000);
 assert.equal(q.moduleKeys.length,6);
});
test('bundle prices are total, not base plus modules',()=>{
 const q=quoteEnterpriseProposal({seats:5,base:'enterprise',bundle:'people_growth'});
 assert.equal(q.monthlyPerSeatCents,5800);
 assert.equal(q.annualPrepayCents,348000);
});
test('additional modules are charged once outside bundle, capped at 80',()=>{
 const q=quoteEnterpriseProposal({seats:5,base:'enterprise',bundle:'workforce',modules:['workforce_pro','prisma_intelligence']});
 assert.equal(q.monthlyPerSeatCents,6300);
});
test('essential and growth do not receive enterprise add-ons',()=>{
 assert.equal(quoteEnterpriseProposal({seats:5,base:'essential'}).monthlyPerSeatCents,2000);
 assert.equal(quoteEnterpriseProposal({seats:5,base:'growth'}).monthlyPerSeatCents,3000);
 assert.throws(()=>quoteEnterpriseProposal({seats:5,base:'growth',modules:['finance_pro']}),/MODULES_REQUIRE_ENTERPRISE/);
 assert.throws(()=>quoteEnterpriseProposal({seats:5,base:'growth',bundle:'complete'}),/BUNDLE_REQUIRES_ENTERPRISE/);
});
test('minimum seats and unknown SKUs fail closed',()=>{
 for(const seats of [0,1,4,5.5,-1,Number.NaN])assert.throws(()=>quoteEnterpriseProposal({seats,base:'enterprise'}),/MIN_FIVE_SEATS/);
 assert.throws(()=>quoteEnterpriseProposal({seats:5,base:'enterprise',modules:['invalid']}),/UNKNOWN_MODULE/);
 assert.throws(()=>quoteEnterpriseProposal({seats:5,base:'enterprise',bundle:'invalid'}),/UNKNOWN_BUNDLE/);
});

test('duplicate modules do not produce duplicate charges or seats',()=>{
 const original=quoteEnterpriseProposal({seats:5,base:'enterprise',modules:['nara_copilot']});
 const duplicate=quoteEnterpriseProposal({seats:5,base:'enterprise',modules:['nara_copilot','nara_copilot']});
 assert.equal(original.annualPrepayCents,duplicate.annualPrepayCents);
 assert.deepEqual(original.moduleKeys,duplicate.moduleKeys);
 assert.equal(duplicate.moduleKeys.length,1);
});
test('unreasonably high seat counts fail closed on safe-integer financial overflow',()=>{
 assert.throws(()=>quoteEnterpriseProposal({
  seats:Number.MAX_SAFE_INTEGER,base:'enterprise',bundle:'complete'
 }),/AMOUNT_OVERFLOW/);
});

const {quoteRhCommercialCandidate}=await import('../lib/enterprise-modular-pricing-proposal.ts');
test('RH offer reuses TOTAL Workforce price and never bills each RH screen',()=>{
 const q=quoteRhCommercialCandidate({seats:5});
 assert.equal(q.monthlyPerSeatCents,4800);
 assert.equal(q.monthlyEquivalentCents,24000);
 assert.equal(q.monthlyRecurringCents,24000);
 assert.equal(q.billingInterval,'month');
 assert.equal('annualPrepayCents' in q,false);
 assert.equal(q.stripePriceId,null);
 assert.ok(Object.values(q.commercialScope).every(x=>x.separatelyBillable===false));
 assert.equal(q.standaloneModulePrices,null);
 assert.equal(q.checkoutEnabled,false);
 assert.equal(q.grantsEntitlements,false);
 assert.equal(q.preservesExistingFreeRights,true);
});
test('RH prevents implicit extra charges to existing contracts',()=>{
 assert.throws(()=>quoteRhCommercialCandidate({seats:5,hasExistingContract:true}),/CONTRACT_RECONCILIATION_REQUIRED/);
 for(const seats of [4,5.1,NaN])assert.throws(()=>quoteRhCommercialCandidate({seats}));
});
