import test from 'node:test';
import assert from 'node:assert/strict';
import {loadTs} from './helpers/load-typescript.mjs';
import {renewalProjection} from '../lib/company-lifecycle-policy.mjs';
const {parseBillingCurrency,usdCentsFromMxn,monthlyAmount,monthlyPriceId,monthlyPriceBinding,usdBillingConfigured}=loadTs('lib/billing-currency.ts');
const {basePriceToPlan}=loadTs('lib/billing-interval.ts');
const env={GARCILOGA_USD_BILLING_ENABLED:'1',STRIPE_STARTER_PRICE_ID:'price_mxn_s',STRIPE_PRO_PRICE_ID:'price_mxn_p',STRIPE_STARTER_USD_PRICE_ID:'price_usd_s',STRIPE_PRO_USD_PRICE_ID:'price_usd_p'};
test('fixed 19.60 conversion rounds per unit in integer cents',()=>{
  assert.equal(usdCentsFromMxn(24900),1270);assert.equal(usdCentsFromMxn(69900),3566);
  assert.equal(usdCentsFromMxn(0),0);assert.equal(usdCentsFromMxn(49),3);
  for(const value of [-1,NaN,Infinity,2.5,Number.MAX_SAFE_INTEGER+1])assert.throws(()=>usdCentsFromMxn(value));
  assert.equal(monthlyAmount('starter','mxn'),24900);assert.equal(monthlyAmount('pro','usd'),3566);
  assert.equal(renewalProjection({current:7,pending:2,plan:'starter',currency:'usd'}).nextAmount.base,6350);
  assert.equal(renewalProjection({current:7,pending:2,plan:'pro',currency:null}).nextAmount.base,null);
});
test('currency is strict and legacy requests keep MXN',()=>{
  for(const value of [undefined,null,'','mxn'])assert.equal(parseBillingCurrency(value),'mxn');
  assert.equal(parseBillingCurrency('usd'),'usd');
  for(const value of ['USD','eur',{},1])assert.equal(parseBillingCurrency(value),null);
});
test('USD needs explicit activation and unambiguous price bindings',()=>{
  assert.equal(usdBillingConfigured(env),true);
  assert.equal(usdBillingConfigured({...env,GARCILOGA_USD_BILLING_ENABLED:''}),false);
  assert.equal(usdBillingConfigured({...env,STRIPE_PRO_USD_PRICE_ID:''}),false);
  assert.equal(usdBillingConfigured({...env,STRIPE_PRO_USD_PRICE_ID:env.STRIPE_STARTER_USD_PRICE_ID}),false);
  assert.equal(usdBillingConfigured({...env,STRIPE_PRO_USD_PRICE_ID:env.STRIPE_PRO_PRICE_ID}),false);
  assert.deepEqual(monthlyPriceBinding('price_usd_p',env),{plan:'pro',currency:'usd',cents:3566});
  assert.equal(monthlyPriceId('starter','usd',{}),null);
  assert.equal(monthlyPriceBinding('unknown',env),null);
  assert.equal(basePriceToPlan(env).price_usd_s,'starter');
});
test('USD seat prices retain currency, amount and licensed monthly validation',()=>{
  const {validSeatPrice}=loadTs('lib/seat-policy.ts');
  const price={currency:'usd',unit_amount:1270,billing_scheme:'per_unit',recurring:{interval:'month',interval_count:1,usage_type:'licensed'}};
  assert.equal(validSeatPrice(price,1270,'usd'),true);
  assert.equal(validSeatPrice(price,1270),false);
  assert.equal(validSeatPrice({...price,unit_amount:24900},1270,'usd'),false);
});
test('USD renewal preserves the authorized original price in both phases',async()=>{
 const key='STRIPE_STARTER_USD_PRICE_ID',old=process.env[key];process.env[key]='price_usd_starter';
 try{
  const start=Math.floor(Date.now()/1000)-100,end=start+86400,calls=[];
  const item={price:{id:'price_usd_starter',currency:'usd',unit_amount:1270,billing_scheme:'per_unit',recurring:{interval:'month',interval_count:1,usage_type:'licensed'}},quantity:7,current_period_start:start,current_period_end:end};
  const stripe={subscriptions:{retrieve:async()=>({id:'sub_test',items:{data:[item]},discounts:[],default_tax_rates:[]})},invoices:{list:async()=>({data:[]})},subscriptionSchedules:{create:async()=>({id:'sched_test',current_phase:{start_date:start}}),update:async(id,body)=>{calls.push({id,body});return{id};}}};
  const {scheduleSeatRenewal}=loadTs('lib/company-renewals.ts',{'./admin':{}});
  await scheduleSeatRenewal(stripe,{organization_id:'org_test',subscription_id:'sub_test',desired_seats:5,contracted_seats:7,target_period_end:new Date(end*1000).toISOString(),revision:1});
  assert.equal(calls.length,1);assert.deepEqual(calls[0].body.phases.map(p=>p.items[0].price),['price_usd_starter','price_usd_starter']);
  assert.equal(calls[0].body.phases[1].items[0].quantity,5);
  item.price.currency='mxn';await assert.rejects(()=>scheduleSeatRenewal(stripe,{organization_id:'org_test',subscription_id:'sub_test',desired_seats:5,contracted_seats:7,target_period_end:new Date(end*1000).toISOString(),revision:2}));
  assert.equal(calls.length,1);
 }finally{if(old===undefined)delete process.env[key];else process.env[key]=old;}
});
