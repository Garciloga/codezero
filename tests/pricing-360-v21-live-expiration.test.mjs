import test from 'node:test';
import assert from 'node:assert/strict';
import {expireSignedV21Checkout} from '../lib/commercial/pricing-360-v21-live-expiration.mjs';

const org='00000000-0000-4000-8000-000000000001';
const order='00000000-0000-4000-8000-000000000002';
const env={VERCEL_ENV:'production',CODEZERO_ENVIRONMENT:'production',
  NEXT_PUBLIC_SUPABASE_URL:'https://kwfzhpapvpdatdfwhouf.supabase.co',
  GARCILOGA_PRICING_V21_LIVE_WEBHOOK:'1',GARCILOGA_PRICING_V21_LIVE_CHECKOUT:'0',STRIPE_SECRET_KEY:'rk_live_fixture'};
function fixture() {
  const session={id:'cs_live_fixture',livemode:true,mode:'subscription',status:'expired',payment_status:'unpaid',
    invoice:null,subscription:null,customer:'cus_fixture',expires_at:1795690000,client_reference_id:order,
    metadata:{scope:'garciloga_pricing_v2_1_live',catalog_version:'2026-11-26-v2.1',organization_id:org,order_id:order,plan_key:'essential'}};
  const observed=structuredClone(session);
  let reads=0;
  const input={env,event:{livemode:true,type:'checkout.session.expired',data:{object:observed}},
    stripe:{checkout:{sessions:{retrieve:async id=>{assert.equal(id,session.id);reads++;return session;}}}}};
  return {session,observed,input,reads:()=>reads};
}

test('rechecks the exact unpaid session and requires a durable commit even when new purchases are closed',async()=>{
  for(const outcome of ['expired','duplicate']){
    const {input,session}=fixture();
    await expireSignedV21Checkout({...input,expire:async x=>{
      assert.deepEqual(x,{orderId:order,organizationId:org,sessionId:session.id,customerId:session.customer,
        plan:'essential',expiresAt:session.expires_at});
      return {orderId:order,sessionId:session.id,outcome};
    }});
  }
});

test('rejects non-Live or paid snapshots before reading from Stripe',async()=>{
  const {input,observed,reads}=fixture();
  const expire=async()=>assert.fail('no order should be changed');
  await assert.rejects(()=>expireSignedV21Checkout({...input,env:{...env,GARCILOGA_PRICING_V21_LIVE_WEBHOOK:'0'},expire}),/V21_LIVE_DISABLED/);
  observed.payment_status='paid';
  await assert.rejects(()=>expireSignedV21Checkout({...input,expire}),/V21_EXPIRATION_INVALID/);
  assert.equal(reads(),0);
});

test('denies provider mismatches, completed sessions, linked invoices, and other organizations',async()=>{
  for(const patch of [{status:'complete'},{invoice:'in_fixture'},{subscription:'sub_fixture'},
    {customer:'cus_other'},{expires_at:1795690001},{livemode:false}]){
    const {input,session}=fixture();
    Object.assign(session,patch);
    await assert.rejects(()=>expireSignedV21Checkout({...input,expire:async()=>assert.fail('must not expire')}),/V21_EXPIRATION_MISMATCH/);
  }
  const {input,session}=fixture();
  session.metadata.organization_id=order;
  await assert.rejects(()=>expireSignedV21Checkout({...input,expire:async()=>assert.fail('must not expire')}),/V21_EXPIRATION_MISMATCH/);
});

test('rejects a conflicting acknowledgement',async()=>{
  const {input,session}=fixture();
  await assert.rejects(()=>expireSignedV21Checkout({...input,expire:async()=>({orderId:org,sessionId:session.id,outcome:'expired'})}),/V21_EXPIRATION_NOT_COMMITTED/);
});
