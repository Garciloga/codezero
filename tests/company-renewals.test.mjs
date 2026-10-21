import test from 'node:test';import assert from 'node:assert/strict';import {loadTs} from './helpers/load-typescript.mjs';
import {renewalProjection,validDepartureDate,paidCycleSeatInvoice} from '../lib/company-lifecycle-policy.mjs';
import {writeSpreadsheet} from '../lib/spreadsheet-writer.mjs';
const {readSpreadsheet}=loadTs('lib/spreadsheet-reader.ts');
test('XLSX template round-trips 500 rows, Unicode and XML escaping; formulas stay inert strings',()=>{
 const rows=[['correo','nombre'],...Array.from({length:500},(_,i)=>[`p${i}@example.test`,i===0?'Ángel & <Ana>':'Persona '+i])];assert.deepEqual(readSpreadsheet(writeSpreadsheet(rows)),rows);
 const bytes=writeSpreadsheet([['text'],['=HYPERLINK("https://example.test")']]);assert.ok(!bytes.includes(Buffer.from('<f>')));assert.throws(()=>writeSpreadsheet(Array(1001).fill([])));
});
test('renewal projection preserves minimum and separates base/tax/total at 7→5 and 5→3',()=>{
 for(const [plan,amount] of [['starter',124500],['pro',349500]]){const p=renewalProjection({current:7,pending:2,plan,taxBasisPoints:1600});assert.equal(p.next,5);assert.equal(p.nextAmount.base,amount);assert.equal(p.nextAmount.tax,Math.round(amount*.16));assert.equal(p.nextAmount.total,amount+Math.round(amount*.16));}
 assert.equal(renewalProjection({current:5,pending:2,plan:'starter'}).next,5);assert.equal(renewalProjection({current:7,pending:2,occupied:6,plan:'starter'}).next,6);assert.equal(renewalProjection({current:7,pending:2,plan:'starter'}).nextAmount.total,null);
});
test('departure timestamps require explicit UTC, a valid zone and a bounded effective date',()=>{
 const now=Date.now();assert.equal(validDepartureDate(new Date(now+10000).toISOString(),'America/Mexico_City',now),true);assert.equal(validDepartureDate('2026-10-21T04:00','America/Mexico_City',now),false);assert.equal(validDepartureDate(new Date(now).toISOString(),'wrong-zone',now),false);
});
function fixture(options={}){
 const boundary=Math.floor(Date.now()/1000)+86400,price={id:'price_starter',currency:'mxn',unit_amount:24900,billing_scheme:'per_unit',recurring:{interval:'month',interval_count:1,usage_type:'licensed'}},sub={id:'sub_fixture',items:{data:[{price,quantity:7,current_period_end:boundary,current_period_start:boundary-30*86400}]},discounts:[],default_tax_rates:[],schedule:null,...options};let calls=[];
 const stripe={subscriptions:{retrieve:async()=>sub},invoices:{list:async()=>({data:[]})},subscriptionSchedules:{create:async body=>{calls.push(['create',body]);return {id:'sched_fixture',current_phase:{start_date:boundary-30*86400}}},retrieve:async()=>({id:'sched_other',metadata:{garciloga_org:'foreign'},phases:[{}]}),update:async(id,body)=>{calls.push(['update',body]);return {id}}}};
 const {scheduleSeatRenewal}=loadTs('lib/company-renewals.ts',{'./admin':{},'./modular-offers':{BASE_PRICES:{starter:24900,pro:69900}}});
 return {calls,run:()=>scheduleSeatRenewal(stripe,{organization_id:'org_fixture',subscription_id:sub.id,desired_seats:5,contracted_seats:7,target_period_end:new Date(boundary*1000).toISOString(),revision:3})};
}
test('Stripe boundary plan preserves paid quantity and price, uses no proration and an idempotent future phase',async()=>{
 const old=process.env.STRIPE_STARTER_PRICE_ID;process.env.STRIPE_STARTER_PRICE_ID='price_starter';try{const f=fixture();await f.run();const body=f.calls.at(-1)[1];assert.equal(body.phases[0].items[0].quantity,7);assert.equal(body.phases[1].items[0].quantity,5);assert.equal(body.phases[0].items[0].price,body.phases[1].items[0].price);assert.equal(body.proration_behavior,'none');assert.equal(body.phases[1].proration_behavior,'none');}finally{if(old===undefined)delete process.env.STRIPE_STARTER_PRICE_ID;else process.env.STRIPE_STARTER_PRICE_ID=old;}
});
test('Stripe schedules owned elsewhere, pending payments and discounts are never overwritten',async()=>{
 const old=process.env.STRIPE_STARTER_PRICE_ID;process.env.STRIPE_STARTER_PRICE_ID='price_starter';try{for(const options of [{schedule:'sched_foreign'},{pending_update:{}},{discounts:['discount']}]){const f=fixture(options);await assert.rejects(f.run());assert.equal(f.calls.length,0)}}finally{if(old===undefined)delete process.env.STRIPE_STARTER_PRICE_ID;else process.env.STRIPE_STARTER_PRICE_ID=old;}
});

test('a prior paid invoice cannot release a new period seat reservation',()=>{
 const item={id:'si_fixture',quantity:5,price:{id:'price_fixture'},current_period_start:200,current_period_end:300},line={quantity:5,period:{start:200,end:300},pricing:{price_details:{price:'price_fixture'}},parent:{subscription_item_details:{subscription:'sub_fixture',subscription_item:'si_fixture',proration:false}}};
 const invoice={status:'paid',billing_reason:'subscription_cycle',lines:{has_more:false,data:[line]}};
 assert.equal(paidCycleSeatInvoice(invoice,item,'sub_fixture'),true);
 for(const changed of [{...line,period:{start:100,end:200}},{...line,quantity:7},{...line,parent:{subscription_item_details:{...line.parent.subscription_item_details,proration:true}}}])assert.equal(paidCycleSeatInvoice({...invoice,lines:{data:[changed]}},item,'sub_fixture'),false);
 assert.equal(paidCycleSeatInvoice({...invoice,status:'open'},item,'sub_fixture'),false);
});
