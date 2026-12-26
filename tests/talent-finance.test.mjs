import test from 'node:test';
import assert from 'node:assert/strict';
import { quote, schedule, accept, due, profitability, proration, limits, subscriptionQuote, cfdiDraft, claimWarranty } from '../lib/talent/finance/domain.ts';
import { subscriptionPrice, stripeCatalog } from '../lib/talent/finance/catalog.ts';
import { testStripe, assertTest, draftInvoice } from '../lib/talent/finance/stripe-adapter.ts';
const success = (tier='essential', salary=2000000, extra={}) => quote({ kind:'success', tier, monthlyFixedSalary:salary, taxBps:1600, ...extra });
test('fixed annual salary, approved rates and contractual minima',()=>{
 assert.equal(success().net,2880000); assert.equal(success('professional',3500000).net,7560000);
 assert.equal(success('professional',4500000).net,9720000); assert.equal(success('executive',10000000).net,30000000);
 for(const [tier,min] of [['essential',1800000],['professional',3000000],['executive',6000000]])assert.equal(success(tier,10000).net,min);
 assert.equal(success('essential',2000000,{contractualMinimum:5000000}).net,5000000);
 assert.throws(()=>success('essential',-1)); assert.throws(()=>success('essential',1.2));
});
test('discount authorization, tax configuration and minimum after discount',()=>{
 assert.throws(()=>success('essential',10000,{discountBps:1000,discountReason:'owner approved'}),/MINIMUM/);
 assert.throws(()=>success('essential',2000000,{discountBps:1000}),/REASON/);
 const q=success('professional',4500000,{discountBps:1000,discountReason:'authorized',taxBps:800});
 assert.equal(q.net,8748000);assert.equal(q.tax,699840);assert.equal(q.total,9447840);
 assert.equal(success('essential',2000000,{taxBps:0}).tax,0);
});
test('included assessments never billed twice; duplicate lines rejected',()=>{
 const q=success('professional',4500000,{includedServices:['assessment'],services:[{service:'assessment',quantity:3},{service:'roleplay',quantity:2}]});
 assert.equal(q.lines.find(x=>x.key==='assessment').cents,0); assert.equal(q.net,9720000+498000);
 assert.throws(()=>success('essential',2000000,{services:[{service:'scorecard',quantity:1},{service:'scorecard',quantity:1}]}),/DUPLICATE/);
 assert.throws(()=>success('essential',2000000,{services:[{service:'scorecard',quantity:1,included:true}]}),/INCLUSION/);
});
test('exclusive 30/40/30 consumes fee exactly, rounding never adds a success fee',()=>{
 for(let salary=2000001;salary<2000100;salary++){
  const q=quote({kind:'exclusive',monthlyFixedSalary:salary,exclusiveBps:2700,taxBps:1600});const s=schedule(q);
  assert.equal(s.length,3);assert.equal(s.reduce((v,p)=>v+p.net,0),q.net);assert.equal(s.reduce((v,p)=>v+p.tax,0),q.tax);assert.equal(s.reduce((v,p)=>v+p.total,0),q.total);
 }
 assert.throws(()=>quote({kind:'exclusive',monthlyFixedSalary:2000000,exclusiveBps:2400,taxBps:1600}));
});
test('RPO retainers separate work from success fee and require negotiated minimum',()=>{
 assert.throws(()=>quote({kind:'rpo',rpo:'boutique',monthlyFixedSalary:5000000,taxBps:1600}),/MINIMUM/);
 const q=quote({kind:'rpo',rpo:'boutique',contractualMinimum:1000000,monthlyFixedSalary:5000000,taxBps:1600});
 assert.equal(q.net,1990000*3+5400000);assert.equal(schedule(q).length,4);
});
test('negotiated Enterprise RPO and monthly module addons keep exact nonnegative allocations',()=>{
 const rpo=quote({kind:'rpo',rpo:'enterprise',monthlyFixedSalary:10000000,contractualMinimum:1000000,negotiatedMonthly:5000000,negotiatedSuccessBps:600,negotiatedCapacity:7,taxBps:1600});
 assert.equal(rpo.net,22200000);assert.equal(schedule(rpo).length,4);
 for(let cents=1;cents<100;cents++){
  const q=quote({kind:'services',modules:[{module:'search',monthlyCents:cents,months:12,scope:'agreed capacity'}],discountBps:5000,discountReason:'owner approved',taxBps:5000});
  const s=schedule(q);assert.ok(s.every(p=>p.net>=0&&p.tax>=0));assert.equal(s.reduce((v,p)=>v+p.total,0),q.total);
 }
});
test('annual 15%, independent Products and entitlements',()=>{
 assert.equal(subscriptionPrice('desk','enterprise','month'),99000);assert.equal(subscriptionPrice('scale','standalone','year'),13249800);
 assert.equal(stripeCatalog().length,6);assert.equal(new Set(stripeCatalog().map(p=>p.key)).size,6);
 assert.equal(limits('desk',{users:2,vacancies:2,profiles:100,scorecards:10}),true);
 assert.equal(limits('desk',{users:3,vacancies:2,profiles:100,scorecards:10}),false);
 assert.throws(()=>subscriptionQuote('desk','enterprise','month',false),/ENTERPRISE/);
 assert.equal(proration(249000,499000,15,30),125000);assert.equal(proration(499000,249000,15,30),-125000);assert.equal(proration(249000,499000,0,30),0);
 assert.throws(()=>proration(1,2,31,30));
});
const draft=()=>({quote:success(),termsText:'Conditions approved for this project',termsVersion:'v1',expiresAt:'2026-12-01T00:00:00Z',status:'sent',work:[],commissions:[],evidence:{}});
test('terms, expiry, contract snapshot and milestone evidence',()=>{
 const now=new Date('2026-11-03');const p=accept(draft(),'hash','owner','Authorized signer',now);
 assert.equal(p.contract.termsVersion,'v1');assert.throws(()=>due(p,'success'),/EVIDENCE/);
 p.evidence.effective_start='effective start signed';assert.equal(due(p,'success').net,2880000);
 assert.throws(()=>accept(draft(),'hash','owner','Signer',new Date('2027-01-01')));
 assert.throws(()=>due({...p,status:'canceled'},'success'),/CONTRACT/);
});
test('profitability excludes IVA and refunds, includes hours, fees and commissions',()=>{
 const p=draft();p.work=[{id:'w',minutes:90,hourlyCost:10000,externalCost:5000,description:'sourcing'}];p.commissions=[{id:'c',beneficiary:'partner',bps:1000,approvedBy:'owner'}];
 const r=profitability(p,[{net:100000,gross:116000,stripeFee:3000,refundedNet:10000}]);
 assert.deepEqual([r.revenue,r.costs,r.commissions,r.margin],[90000,23000,9000,58000]);
});
test('one replacement, no cash refund, exclusions and dates',()=>{
 const p={...draft(),warranty:{start:'2026-11-01',paidOnTime:true}};
 const claim=claimWarranty(p,'resignation',new Date('2026-11-03'));assert.ok(claim.warranty.claimedAt);
 assert.throws(()=>claimWarranty(claim,'resignation',new Date('2026-11-04')));
 assert.throws(()=>claimWarranty(p,'restructure',new Date('2026-11-03')));
 assert.throws(()=>claimWarranty(p,'performance',new Date('2027-01-01')));
});
test('CFDI remains a draft with explicit receiver and tax data',()=>{
 const f={rfc:'AAA010101AAA',legalName:'Test SA',postalCode:'01000',taxRegime:'601',cfdiUse:'G03',email:'a@example.test',paymentMethod:'PPD',paymentForm:'99',productCode:'80111700',unitCode:'E48'};
 assert.equal(cfdiDraft(f,success()).status,'draft_not_stamped'); assert.throws(()=>cfdiDraft({...f,rfc:'bad'},success()));
});
test('fail closed on missing or live keys/resources',()=>{
 assert.throws(()=>testStripe({}),/TEST_UNAVAILABLE/);assert.throws(()=>testStripe({STRIPE_TEST_SECRET_KEY:'sk_live_REDACTED'}),/TEST_UNAVAILABLE/);
 assert.throws(()=>assertTest({livemode:true}),/LIVE/);assert.throws(()=>assertTest({}),/LIVE/);
});
test('Stripe invoice adapter excludes pending items, stays draft and uses stable retry keys',async()=>{
 const calls=[];const stripe={customers:{retrieve:async()=>({id:'cus_test',livemode:false})},invoices:{create:async(p,o)=>{calls.push(['invoice',p,o]);return{id:'in_test',livemode:false}},listLineItems:async()=>({data:[{id:'il_test'}]}),updateLineItem:async()=>{},retrieve:async()=>({id:'in_test',total:11600})},invoiceItems:{create:async(p,o)=>{calls.push(['line',p,o])}}};
 for(let n=0;n<2;n++)await draftInvoice(stripe,{customer:'cus_test',key:'stable',net:10000,taxBps:1600,taxCents:1600,description:'Test'});
 assert.equal(calls[0][1].auto_advance,false);assert.equal(calls[0][1].pending_invoice_items_behavior,'exclude');
 assert.equal(calls[0][2].idempotencyKey,calls[2][2].idempotencyKey);assert.equal(calls[1][1].invoice,'in_test');
});
