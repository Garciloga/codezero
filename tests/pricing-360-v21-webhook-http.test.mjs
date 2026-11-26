import test from 'node:test';
import assert from 'node:assert/strict';
import Stripe from 'stripe';
import {receiveQaWebhook} from '../lib/commercial/pricing-360-v21-webhook-http.mjs';
const secret='whsec_fixtureonlynonetwork',env={CODEZERO_ENVIRONMENT:'sandbox',CODEZERO_WORKSPACE_SANDBOX:'1',CODEZERO_SANDBOX_PROJECT_REF:'lfbviwinvgcydgcpfezp',NEXT_PUBLIC_SUPABASE_URL:'https://lfbviwinvgcydgcpfezp.supabase.co',VERCEL_ENV:'preview',GARCILOGA_PRICING_V2_QA:'1',GARCILOGA_PRICING_V21_WEBHOOK_QA:'1',STRIPE_TEST_SECRET_KEY:'sk_test_fixture',STRIPE_V21_QA_WEBHOOK_SECRET:secret};
const stripe=new Stripe('sk_test_fixture');
const event={id:'evt_fixture',livemode:false,type:'invoice.paid',data:{object:{id:'in_fixture',livemode:false,parent:{subscription_details:{metadata:{scope:'gc_v21_isolated_checkout_smoke',no_entitlements:'true'}}}}}};
const payload=JSON.stringify(event);
const sig=body=>stripe.webhooks.generateTestHeaderString({payload:body,secret});
function req(body=payload,signature=sig(body),headers={}){return new Request('https://qa.garciloga.com/api/commercial/pricing-v21/qa-webhook',{method:'POST',body,headers:{'stripe-signature':signature,...headers}})}
function deps(over={}){return {env,createStripe:()=>stripe,loadOrder:async()=>{throw Error('must not load')},...over}}
test('disabled boundary does not construct provider client',async()=>{const r=await receiveQaWebhook(req(),deps({env:{...env,VERCEL_ENV:'production'},createStripe:()=>{throw Error('must not call')}}));assert.equal(r.status,404)});
test('real Stripe HMAC on signed isolated HTTP request',async()=>{const r=await receiveQaWebhook(req(),deps());assert.equal(r.status,200);assert.deepEqual(await r.json(),{reason:'IGNORED',grantsEntitlements:false});assert.match(r.headers.get('cache-control'),/no-store/)});
test('tampered body and missing signature rejected',async()=>{assert.equal((await receiveQaWebhook(req(payload+' ',sig(payload)),deps())).status,400);assert.equal((await receiveQaWebhook(req(payload,''),deps())).status,400)});
test('bounded body and declared size before provider',async()=>{assert.equal((await receiveQaWebhook(req('a'.repeat(262145),'x'),deps())).status,413);assert.equal((await receiveQaWebhook(req(payload,sig(payload),{'content-length':'262145'}),deps())).status,413)});
test('a signed target event without a bound order is never acknowledged',async()=>{const body=JSON.stringify({...event,data:{object:{...event.data.object,parent:{subscription_details:{metadata:{scope:'garciloga_pricing_v2_1_test',catalog_version:'2026-11-26-v2.1',order_id:'00000000-0000-4000-8000-000000000001',organization_id:'00000000-0000-4000-8000-000000000002'}}}}}});const r=await receiveQaWebhook(req(body),deps({loadOrder:async()=>null}));assert.equal(r.status,409);assert.equal((await r.json()).reason,'ORDER_NOT_BOUND')});
