import {test} from 'node:test';
import assert from 'node:assert/strict';
import {estimateFee,placementHandoff,warrantyEligibility} from '../lib/talent/finance/model.mjs';
import {createTestAdapter} from '../lib/talent/finance/stripe-test.mjs';
const agreement={id:'agreement',version:1,currency:'MXN',model:'success',rateBps:1200,minimumCents:1800000};
test('success fee, minimum, proposal and separate fiscal state',()=>{
 assert.equal(estimateFee(10000000,agreement).amountCents,1800000);
 const fee=estimateFee(60000000,agreement);assert.equal(fee.amountCents,7200000);
 assert.equal(fee.approval,'proposal');assert.equal(fee.taxCents,null);
});
test('retained milestones total a single fee with cent residual',()=>{
 const fee=estimateFee(100000003,{...agreement,model:'retained',rateBps:2500});
 assert.equal(fee.installments.reduce((a,b)=>a+b,0),fee.amountCents);
 assert.equal(fee.installments.length,3);
});
test('invalid amounts, currencies and overflow fail closed',()=>{
 for(const n of [-1,1.2,NaN])assert.throws(()=>estimateFee(n,agreement));
 assert.throws(()=>estimateFee(1,{...agreement,currency:'USD'}));
 assert.throws(()=>estimateFee(1,{...agreement,version:0}));
});
test('handoff contains no educational access or assessments and stable key',()=>{
 const p={id:'p',organization_id:'o',application_id:'a',offer_id:'f',start_date:'2026-11-03',status:'active'};
 const a={id:'a',organization_id:'o',stage:'hired'},f={id:'f',application_id:'a',organization_id:'o',status:'accepted'};
 assert.deepEqual(placementHandoff(p,a,f),placementHandoff(p,a,f));
 assert.throws(()=>placementHandoff(p,a,{...f,status:'sent'}));
 assert.throws(()=>placementHandoff(p,{...a,organization_id:'other'},f));
 assert.throws(()=>placementHandoff(p,{...a,stage:'offer'},f));
});
test('warranty window requires approved version and human review',()=>{
 const w={startDate:'2026-11-03',days:30,conditionsVersion:'v1',approved:true};
 assert.equal(warrantyEligibility(w,'2026-11-03').state,'eligible_for_human_review');
 assert.equal(warrantyEligibility(w,'2026-12-03').state,'expired');
 assert.equal(warrantyEligibility(w,'2026-11-02').state,'not_started');
 assert.throws(()=>warrantyEligibility({...w,approved:false},'2026-11-03'));
 assert.throws(()=>warrantyEligibility(w,'2026-02-30'));
});
test('adapter blocks absent and live credentials before constructing client',()=>{
 class Forbidden {constructor(){assert.fail('client constructed');}}
 for(const key of [undefined,'sk_live_fixture','rk_live_fixture']) assert.throws(()=>createTestAdapter({STRIPE_TEST_SECRET_KEY:key},Forbidden),/TEST_CONFIG_REQUIRED/);
});
test('adapter delegates signature verification and blocks live objects',async()=>{
 let event={id:'evt_fixture',livemode:false,data:{object:{livemode:false}}};
 class Fake {webhooks={constructEvent:(_raw,sig)=>{if(sig!=='signed')throw Error('INVALID_SIGNATURE');return event;}};invoices={retrieve:async()=>event.data.object};}
 const adapter=createTestAdapter({STRIPE_TEST_SECRET_KEY:'rk_test_fixture',STRIPE_TEST_WEBHOOK_SECRET:'whsec_fixture'},Fake);
 assert.throws(()=>adapter.verify('raw','bad'),/INVALID_SIGNATURE/);
 assert.equal(adapter.verify('raw','signed').id,'evt_fixture');
 event={...event,livemode:true};assert.throws(()=>adapter.verify('raw','signed'),/MODE_BLOCKED/);
 event={...event,livemode:false,data:{object:{livemode:true}}};assert.throws(()=>adapter.verify('raw','signed'));
 await assert.rejects(adapter.invoice('in_fixture'),/MODE_BLOCKED/);
});
