import test from 'node:test';
import assert from 'node:assert/strict';
import {prepareStripeTestUpgrade,summarizeStripeUpgradePreview} from '../lib/p0/stripe-upgrade-quote.mjs';
const sub={id:'sub_testabc',customer:'cus_testabc',status:'active',pending_update:null,
 items:{has_more:false,data:[{id:'si_testabc',quantity:1,current_period_start:10000,current_period_end:20000,
 price:{id:'price_teststarter',currency:'mxn',recurring:{usage_type:'licensed',interval:'month',interval_count:1}}}]}
};
const request={subscription:sub,customerId:'cus_testabc',currentPriceId:'price_teststarter',targetPriceId:'price_testpro',now:15000};
test('builds a read-only Stripe preview from the current base item and unchanged billing period',()=>{
 const r=prepareStripeTestUpgrade(request);
 assert.equal(r.intent.kind,'preview_only');
 assert.equal(r.intent.customerConfirmationRequired,true);
 assert.equal(r.parameters.subscription,'sub_testabc');
 assert.deepEqual(r.parameters.subscription_details.items,[{id:'si_testabc',price:'price_testpro',quantity:1}]);
 assert.equal(r.parameters.subscription_details.proration_date,15000);
 assert.equal(r.parameters.subscription_details.proration_behavior,'always_invoice');
});
test('rejects foreign customer, wrong existing price, extra subscription items and pending changes',()=>{
 const invalid=[
 {...request,customerId:'cus_other'},
 {...request,currentPriceId:'price_other'},
 {...request,subscription:{...sub,items:{...sub.items,data:[...sub.items.data,...sub.items.data]}}},
 {...request,subscription:{...sub,pending_update:{expires_at:16000}}},
 {...request,subscription:{...sub,status:'past_due'}},
 {...request,subscription:{...sub,cancel_at_period_end:true}},
 {...request,now:20000}
 ];
 for(const candidate of invalid)assert.throws(()=>prepareStripeTestUpgrade(candidate));
});
test('reads Stripe preview totals and credits without guessing prices',()=>{
 const preview={currency:'mxn',amount_due:18300,total:18300,lines:{has_more:false,data:[
 {amount:-12000,parent:{subscription_item_details:{proration:true}}},
 {amount:30000,parent:{subscription_item_details:{proration:true}}},
 {amount:300,parent:{invoice_item_details:{}}}
 ]}};
 const s=summarizeStripeUpgradePreview(preview,'mxn');
 assert.equal(s.creditCents,-12000);
 assert.equal(s.additionalChargeCents,30000);
 assert.equal(s.amountDueCents,18300);
 assert.equal(s.previewOnly,true);
});
test('rejects partial Stripe invoice lines and inconsistent currency',()=>{
 const p={currency:'mxn',amount_due:100,total:100,lines:{has_more:false,data:[]}};
 assert.throws(()=>summarizeStripeUpgradePreview(p,'usd'));
 assert.throws(()=>summarizeStripeUpgradePreview({...p,lines:{...p.lines,has_more:true}},'mxn'));
});

test('rejects malformed and foreign-currency invoice line items rather than showing partial credits',()=>{
 const basic={currency:'mxn',amount_due:18000,total:18000,lines:{has_more:false,data:[
  {amount:-5000,currency:'mxn',proration:true},
  {amount:23000,currency:'mxn',proration:true}
 ]}};
 assert.equal(summarizeStripeUpgradePreview(basic,'mxn').creditCents,-5000);
 for(const bad of [
  {...basic,lines:{...basic.lines,data:[...basic.lines.data,{amount:'12',currency:'mxn'}]}},
  {...basic,lines:{...basic.lines,data:[{amount:50,currency:'usd',proration:true}]}},
  {...basic,lines:{...basic.lines,data:[null]}},
  {...basic,amount_due:-1}
 ])assert.throws(()=>summarizeStripeUpgradePreview(bad,'mxn'),/STRIPE_PREVIEW_INVALID_LINES/);
});
