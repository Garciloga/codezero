import test from 'node:test';
import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
registerHooks({resolve(s,c,next){
 if(s==='server-only')return {url:'data:text/javascript,export%20%7B%7D',shortCircuit:true};
 if(s==='./enterprise-qa-test-price-provisioning-policy')
  return next('./enterprise-qa-test-price-provisioning-policy.ts',c);
 return next(s,c);
}});
const {provisionEnterpriseStripeTestPrice}=await import('../lib/enterprise-qa-test-price-provisioning-server.ts');
const org='11111111-1111-4111-8111-111111111111',quoteId='22222222-2222-4222-8222-222222222222';
const key='gc_enterprise_modular_v1_enterprise_custom_prisma_intelligence_year';
const qa={CODEZERO_WORKSPACE_SANDBOX:'1',CODEZERO_ENVIRONMENT:'sandbox',VERCEL_ENV:'preview',
 NEXT_PUBLIC_SUPABASE_URL:'https://lfbviwinvgcydgcpfezp.supabase.co',
 CODEZERO_SANDBOX_PROJECT_REF:'lfbviwinvgcydgcpfezp',
 GARCILOGA_ENTERPRISE_QUOTES_SCHEMA_VERIFIED:'1',GARCILOGA_ENTERPRISE_QUOTE_WRITES:'1',
 GARCILOGA_ENTERPRISE_QUOTE_CUSTOMER_ACTIONS:'1',GARCILOGA_ENTERPRISE_STRIPE_TEST_SESSIONS:'1',
 GARCILOGA_ENTERPRISE_STRIPE_TEST_PRICES_VERIFIED:'1',GARCILOGA_ENTERPRISE_STRIPE_TEST_PRICE_ON_DEMAND:'1',
 GARCILOGA_ENTERPRISE_STRIPE_TEST_PRODUCT_ID:'prod_qaexample',STRIPE_TEST_SECRET_KEY:'sk_test_mock'};
const quote=()=>({organizationId:org,quoteId,revision:3,state:'owner_approved',
 expiresAt:new Date(Date.now()+86400000).toISOString(),amountVerified:true,annualPrepayCents:330000,
 request:{seats:5,base:'enterprise',modules:['prisma_intelligence']}});
async function withEnv(run,overrides={}){
 const changes={...qa,...overrides},previous={};
 for(const [k,v] of Object.entries(changes)){previous[k]=process.env[k];process.env[k]=v;}
 try{return await run();}finally{for(const [k,v] of Object.entries(previous))
  if(v===undefined)delete process.env[k];else process.env[k]=v;}
}
const price=(other={})=>({id:'price_syntheticqa',livemode:false,active:true,
 lookup_key:key,currency:'mxn',unit_amount:66000,recurring:{interval:'year',interval_count:1},...other});
function stripeMock(prices=[],invalidProduct=false){
 const s={prices:[...prices],creations:[],lists:0,products:0};
 return {s,prices:{
  async list({lookup_keys,active,limit}){
   assert.deepEqual(lookup_keys,[key]);assert.equal(active,true);assert.equal(limit,2);
   s.lists++;return {data:s.prices.filter(x=>x.active&&x.lookup_key===key).slice(0,limit)};
  },
  async create(payload,opts){
   s.creations.push({payload,opts});const created=price();s.prices.push(created);return created;
  }
 },products:{async retrieve(id){
  assert.equal(id,'prod_qaexample');s.products++;
  return {id,active:true,livemode:false,metadata:{project:'garciloga',environment:'qa',
   scope:invalidProduct?'other':'qa_only',commercial_status:'unapproved_proposal',
   proposal_version:'enterprise-modular-proposal-2026-11-05'}};
 }}};
}
const args=(stripe,patch={})=>({stripe,testSecretKey:'sk_test_mock',organizationId:org,
 quoteId,expectedRevision:3,quote:quote(),...patch});
test('actual server creates one annual MXN test price and reuses it on retry',async()=>{
 await withEnv(async()=>{
  const stripe=stripeMock();const a=await provisionEnterpriseStripeTestPrice(args(stripe));
  const b=await provisionEnterpriseStripeTestPrice(args(stripe));
  assert.equal(a.priceId,b.priceId);assert.equal(a.quantity,5);
  assert.equal(a.expectedAnnualTotalCents,330000);assert.equal(stripe.s.creations.length,1);
  const {payload,opts}=stripe.s.creations[0];
  assert.equal(payload.product,'prod_qaexample');assert.equal(payload.lookup_key,key);
  assert.equal(payload.unit_amount,66000);assert.equal(payload.currency,'mxn');
  assert.equal(payload.recurring.interval,'year');assert.equal(payload.tax_behavior,'exclusive');
  assert.equal(payload.metadata.scope,'qa_only');assert.match(opts.idempotencyKey,/^gc-enterprise-qa-price-/);
 });
});
test('two matching active prices fail closed and never create a third',async()=>{
 await withEnv(async()=>{
  const stripe=stripeMock([price(),price({id:'price_syntheticduplicate'})]);
  await assert.rejects(provisionEnterpriseStripeTestPrice(args(stripe)),/TEST_PRICE_NOT_UNIQUE/);
  assert.equal(stripe.s.creations.length,0);assert.equal(stripe.s.products,0);
 });
});
test('incorrect existing price fails, without replacing it',async()=>{
 await withEnv(async()=>{
  const stripe=stripeMock([price({unit_amount:25000})]);
  await assert.rejects(provisionEnterpriseStripeTestPrice(args(stripe)),/TEST_PRICE_MISMATCH/);
  assert.equal(stripe.s.creations.length,0);
 });
});
test('untrusted product metadata prevents price creation',async()=>{
 await withEnv(async()=>{
  const stripe=stripeMock([],true);
  await assert.rejects(provisionEnterpriseStripeTestPrice(args(stripe)),/TEST_PRICE_QA_PRODUCT_INVALID/);
  assert.equal(stripe.s.creations.length,0);
 });
});
test('stale, unapproved, wrong-tenant or changed amount cannot create price',async()=>{
 await withEnv(async()=>{
  for(const bad of [{...quote(),state:'submitted'},
   {...quote(),expiresAt:new Date(Date.now()-1000).toISOString()},
   {...quote(),organizationId:'33333333-3333-4333-8333-333333333333'},
   {...quote(),annualPrepayCents:1}]){
   const stripe=stripeMock();
   await assert.rejects(provisionEnterpriseStripeTestPrice(args(stripe,{quote:bad})));
   assert.equal(stripe.s.lists,0);assert.equal(stripe.s.creations.length,0);
  }
 });
});
test('disabled QA flag, production context or live key are denied',async()=>{
 await withEnv(async()=>{
  const stripe=stripeMock();
  await assert.rejects(provisionEnterpriseStripeTestPrice(args(stripe,{testSecretKey:'sk_live_forbidden'})),/ENTERPRISE_TEST_KEY_REQUIRED/);
  assert.equal(stripe.s.creations.length,0);
 });
 for(const bad of [{GARCILOGA_ENTERPRISE_STRIPE_TEST_PRICE_ON_DEMAND:'0'},{VERCEL_ENV:'production'}]){
  await withEnv(async()=>{
   const stripe=stripeMock();
   await assert.rejects(provisionEnterpriseStripeTestPrice(args(stripe)),/TEST_PRICE_NOT_UNIQUE/);
   assert.equal(stripe.s.creations.length,0);
  },bad);
 }
});
