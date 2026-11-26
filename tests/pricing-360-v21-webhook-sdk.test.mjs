import test from 'node:test';
import assert from 'node:assert/strict';
import Stripe from 'stripe';
import {previewQaWebhook} from '../lib/commercial/pricing-360-v21-webhook-preview.mjs';

const secret='whsec_fixtureonlynonetwork';
const env={CODEZERO_ENVIRONMENT:'sandbox',CODEZERO_WORKSPACE_SANDBOX:'1',CODEZERO_SANDBOX_PROJECT_REF:'lfbviwinvgcydgcpfezp',NEXT_PUBLIC_SUPABASE_URL:'https://lfbviwinvgcydgcpfezp.supabase.co',VERCEL_ENV:'preview',GARCILOGA_PRICING_V2_QA:'1',GARCILOGA_PRICING_V21_WEBHOOK_QA:'1',STRIPE_TEST_SECRET_KEY:'sk_test_fixture',STRIPE_V21_QA_WEBHOOK_SECRET:secret};
// Local SDK HMAC only. No real key or network access.
const stripe=new Stripe('sk_test_fixture');
const fixture={id:'evt_fixture',object:'event',livemode:false,type:'invoice.paid',data:{object:{id:'in_fixture',livemode:false,parent:{subscription_details:{metadata:{scope:'gc_v21_isolated_checkout_smoke',no_entitlements:'true'}}}}}};
const payload=JSON.stringify(fixture);
const sign=(body=payload, timestamp=Math.floor(Date.now()/1000),key=secret)=>stripe.webhooks.generateTestHeaderString({payload:body,secret:key,timestamp});
const check=async(rawBody,signature,patch={})=>previewQaWebhook({rawBody,signature,env,stripe,loadOrder:async()=>{throw Error('must not load order')},...patch});
test('actual Stripe SDK validates locally signed isolated event without loading tenant',async()=>{const r=await check(payload,sign());assert.equal(r.reason,'UNRELATED_OR_ISOLATED');assert.equal(r.grantsEntitlements,false)});
test('actual Stripe SDK rejects altered body, wrong secret and stale timestamp',async()=>{for(const [body,sig] of [[payload+' ',sign()],[payload,sign(payload,Math.floor(Date.now()/1000),'whsec_other')],[payload,sign(payload,Math.floor(Date.now()/1000)-601)]])assert.equal((await check(body,sig)).reason,'INVALID_SIGNATURE')});
test('authentic HMAC alone does not authorize live mode or tenant mismatch', async () => {
 const live = JSON.stringify({...fixture, livemode:true});
 assert.equal((await check(live,sign(live))).reason,'INVALID_EVENT_MODE');

 const orderId = '00000000-0000-4000-8000-000000000001';
 const organizationId = '00000000-0000-4000-8000-000000000002';
 const scoped = structuredClone(fixture);
 scoped.data.object.parent.subscription_details.metadata = {
  scope:'garciloga_pricing_v2_1_test', catalog_version:'2026-11-26-v2.1',
  order_id:orderId, organization_id:organizationId
 };
 const body = JSON.stringify(scoped);
 const result = await check(body,sign(body),{
  loadOrder:async (id,org) => {
   assert.deepEqual([id,org],[orderId,organizationId]);
   return {id,organizationId:orderId,livemode:false,sessionId:'cs_test_fixture'};
  }
 });
 assert.equal(result.reason,'ORDER_NOT_BOUND');
 assert.equal(result.grantsEntitlements,false);
});
