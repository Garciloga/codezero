import test from 'node:test';
import assert from 'node:assert/strict';
import manifest from '../lib/commercial/pricing-360-v21-live-bindings.json' with {type:'json'};
import {setupLiveCustomer} from '../lib/commercial/pricing-360-v21-live-customer.mjs';

const org='00000000-0000-4000-8000-000000000001';
const actor='00000000-0000-4000-8000-000000000002';
const id='00000000-0000-4000-8000-000000000003';
const now=1795690100;
const env={VERCEL_ENV:'production',CODEZERO_ENVIRONMENT:'production',NEXT_PUBLIC_APP_URL:'https://garciloga.com',
  NEXT_PUBLIC_SUPABASE_URL:'https://kwfzhpapvpdatdfwhouf.supabase.co',STRIPE_SECRET_KEY:'rk_live_fixture',
  GARCILOGA_PRICING_V21_LIVE_WEBHOOK:'1',GARCILOGA_PRICING_V21_LIVE_CHECKOUT:'1',
  GARCILOGA_PRICING_V21_LIVE_TAX_VERIFIED:'1',GARCILOGA_PRICING_V21_LIVE_CUSTOMER_SETUP:'1'};

function fixture() {
  const state={created:0,bound:0,keys:[]};
  const input={env,now,actor:{id:actor},organizationId:org,postalCode:'01000',
    store:{
      reserve:async()=>({id,organizationId:org,postalCode:'01000',createdAt:now-20}),
      bind:async x=>{assert.deepEqual(x,{organizationId:org,actorId:actor,setupId:id,customerId:'cus_fixture'});state.bound++;return 'bound';},
    },
    stripe:{accounts:{retrieve:async()=>({id:manifest.account})},customers:{create:async (data,options)=>{
      state.created++;state.keys.push(options.idempotencyKey);
      return {id:'cus_fixture',livemode:true,address:data.address,metadata:data.metadata};
    }}},
  };
  return {input,state};
}

test('uses a stable provider key across retries and commits only the verified customer',async()=>{
  const {input,state}=fixture();
  for(let i=0;i<2;i++) assert.deepEqual(await setupLiveCustomer(input),{ready:true});
  assert.deepEqual(state.keys,['gc-v21-live-customer-'+id,'gc-v21-live-customer-'+id]);
  assert.equal(state.bound,2);
});

test('closed gates, invalid postal code, and expired attempt stop before Stripe creates anything',async()=>{
  const {input,state}=fixture();
  for(const flag of ['GARCILOGA_PRICING_V21_LIVE_CUSTOMER_SETUP','GARCILOGA_PRICING_V21_LIVE_CHECKOUT']) {
    await assert.rejects(()=>setupLiveCustomer({...input,env:{...env,[flag]:'0'}}),/V21_CUSTOMER_SETUP_DISABLED/);
  }
  await assert.rejects(()=>setupLiveCustomer({...input,postalCode:'1000'}),/V21_CUSTOMER_INPUT_INVALID/);
  input.store.reserve=async()=>({id,organizationId:org,postalCode:'01000',createdAt:now-19*3600});
  await assert.rejects(()=>setupLiveCustomer(input),/V21_CUSTOMER_REVIEW_REQUIRED/);
  assert.equal(state.created,0);
});

test('a different Stripe account, tenant, or country never binds',async()=>{
  for(const change of [
    x=>{x.stripe.accounts.retrieve=async()=>({id:'acct_unrelated'});},
    x=>{x.stripe.customers.create=async data=>({id:'cus_fixture',livemode:true,address:data.address,metadata:{...data.metadata,organization_id:actor}});},
    x=>{x.stripe.customers.create=async data=>({id:'cus_fixture',livemode:true,address:{country:'US',postal_code:'01000'},metadata:data.metadata});},
  ]) {
    const {input,state}=fixture();
    change(input);
    await assert.rejects(()=>setupLiveCustomer(input),/V21_CUSTOMER_PROVIDER_MISMATCH/);
    assert.equal(state.bound,0);
  }
});

test('an existing exact database binding can be retried without creating a customer',async()=>{
  const {input,state}=fixture();
  input.store.reserve=async()=>({organizationId:org,outcome:'already_bound'});
  assert.deepEqual(await setupLiveCustomer(input),{ready:true});
  assert.equal(state.created,0);
});
