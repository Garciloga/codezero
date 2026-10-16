import test from 'node:test';
import assert from 'node:assert/strict';
import {previewStripeTestSeatReductionSchedule} from '../lib/billing/renewal-schedule-preview.ts';
const oneMonth=30*86400;
const start=Date.parse('2026-10-16T00:00:00Z')/1000, end=start+oneMonth;
const intent={kind:'pending_seat_reduction',organizationId:'f9320ea2-b35c-42fa-89de-e133ebba6ed6',subscriptionId:'sub_testOnly001',requestId:'121a7f62-b35c-42fa-89de-e133ebba6ed6',currentSeats:7,nextSeats:5,effectiveAt:new Date(end*1000).toISOString(),applyStripe:false};
const schedule={livemode:false,id:'sub_sched_testOnly001',status:'active',subscriptionId:intent.subscriptionId,customerId:'cus_testOnly001',currentPhase:{start,end},phases:[{start_date:start,end_date:end,items:[{price:'price_testOnly001',quantity:7}]}],flags:{hasDiscounts:false,hasManualTaxRates:false,hasPendingInvoiceItems:false,hasTransfers:false,automaticTaxEnabled:false}};
const input={intent,schedule,trustedCustomerId:schedule.customerId,approvedPriceId:'price_testOnly001',verifiedAt:'2026-10-16T09:00:00Z',taxTreatmentApprovedForTest:true};
const run=(changes={})=>previewStripeTestSeatReductionSchedule({...input,...changes});
const bad=(changes,code)=>assert.throws(()=>run(changes),{message:code});
test('approved Stripe TEST 7→5 preview preserves seven seats for current period without proration',()=>{
 const p=run();assert.equal(p.mode,'test');assert.equal(p.mutationAllowedWithoutProviderRevalidation,false);
 assert.equal(p.requiresPostWriteReadback,true);assert.equal(p.stripeUpdateParams.end_behavior,'release');
 assert.equal(p.stripeUpdateParams.proration_behavior,'none');
 assert.deepEqual(p.stripeUpdateParams.phases.map(p=>p.items[0].quantity),[7,5]);
 assert.equal(p.stripeUpdateParams.phases[0].end_date,end);
 assert.equal(p.stripeUpdateParams.phases[1].start_date,end);
 assert.equal(p.stripeUpdateParams.phases[1].iterations,1);
 assert.ok(p.stripeUpdateParams.phases.every(p=>p.proration_behavior==='none'));
});
test('fails closed on Stripe Live schedule',()=>bad({schedule:{...schedule,livemode:true}},'TEST_SCHEDULE_ONLY'));
test('schedule must belong to exact customer and subscription',()=>{
 bad({trustedCustomerId:'cus_other001'},'SCHEDULE_OWNERSHIP_MISMATCH');
 bad({schedule:{...schedule,subscriptionId:'sub_other001'}},'SCHEDULE_OWNERSHIP_MISMATCH');
});
test('requires active schedule',()=>bad({schedule:{...schedule,status:'released'}},'SCHEDULE_NOT_ACTIVE'));
test('capacity lower than five or not a reduction is rejected',()=>{
 bad({intent:{...intent,nextSeats:4}},'INVALID_SCHEDULE_CAPACITY');
 bad({intent:{...intent,nextSeats:7}},'INVALID_SCHEDULE_CAPACITY');
});
test('refuses unexpected price or changed current quantity',()=>{
 bad({approvedPriceId:'price_other001'},'CURRENT_BILLING_PHASE_NOT_PRESERVED');
 bad({schedule:{...schedule,phases:[{...schedule.phases[0],items:[{...schedule.phases[0].items[0],quantity:8}]}]}},'CURRENT_BILLING_PHASE_NOT_PRESERVED');
});
test('additional schedule phases or combined items cannot be silently replaced',()=>{
 bad({schedule:{...schedule,phases:[...schedule.phases,...schedule.phases]}},'SCHEDULE_CONTAINS_OTHER_CHANGES');
 bad({schedule:{...schedule,phases:[{...schedule.phases[0],items:[...schedule.phases[0].items,...schedule.phases[0].items]}]}},'CURRENT_BILLING_PHASE_NOT_PRESERVED');
});
test('renewal must equal actual Stripe boundary, not a made-up future date',()=>{
 bad({intent:{...intent,effectiveAt:'2026-12-16T00:00:00Z'}},'SCHEDULE_RENEWAL_BOUNDARY_MISMATCH');
 bad({intent:{...intent,effectiveAt:'2026-10-15T00:00:00Z'}},'SCHEDULE_RENEWAL_BOUNDARY_MISMATCH');
});
test('expired or incorrectly positioned current phase is blocked',()=>{
 bad({verifiedAt:'2026-12-01T00:00:00Z'},'SCHEDULE_RENEWAL_BOUNDARY_MISMATCH');
 bad({schedule:{...schedule,currentPhase:{start:end,end:start}}},'SCHEDULE_RENEWAL_BOUNDARY_MISMATCH');
});
test('discounts, manual taxes, transfers, automatic taxes and pending items require dedicated support',()=>{
 for(const key of Object.keys(schedule.flags))bad({schedule:{...schedule,flags:{...schedule.flags,[key]:true}}},'COMPLEX_BILLING_SETTINGS_REQUIRE_REVIEW');
});
test('fiscal treatment must be expressly approved in TEST even if nothing is charged now',()=>bad({taxTreatmentApprovedForTest:false},'TAX_TREATMENT_NOT_APPROVED'));
test('invalid normalized date is rejected',()=>bad({intent:{...intent,effectiveAt:'2026-11-31T00:00:00Z'}},'INVALID_SCHEDULE_TIMESTAMP'));
test('preview is deterministic for idempotency and has no Stripe side effects',()=>assert.deepEqual(run(),run()));

test('missing or unrecognized billing risk flags fail closed',()=>{
 bad({schedule:{...schedule,flags:{}}},'COMPLEX_BILLING_SETTINGS_REQUIRE_REVIEW');
 bad({schedule:{...schedule,flags:{...schedule.flags,unknownRisk:false}}},'COMPLEX_BILLING_SETTINGS_REQUIRE_REVIEW');
});
