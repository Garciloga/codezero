import {startQaCheckout} from './pricing-360-v21-checkout-coordinator.mjs';
import {qaCheckoutConfigured} from './pricing-360-v21-qa-checkout-store.mjs';
const uuid=x=>typeof x==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(x);
const reply=(status,data)=>Response.json(data,{status,headers:{'Cache-Control':'private, no-store, max-age=0'}});
export async function createQaCheckoutHttp(req,{env,authorize,createStripe,createStore,now,start=startQaCheckout}){
 if(!qaCheckoutConfigured(env))return reply(404,{error:'QA_CHECKOUT_DISABLED'});
 if(req.method!=='POST'||req.headers.get('origin')!==env.GARCILOGA_PRICING_V21_QA_ORIGIN)return reply(403,{error:'INVALID_ORIGIN'});
 if(!/^application\/json(?:\s*;|$)/i.test(req.headers.get('content-type')??''))return reply(415,{error:'JSON_REQUIRED'});
 let body;
 try{const reader=req.body?.getReader();if(!reader)return reply(400,{error:'INVALID_REQUEST'});let size=0;const chunks=[];try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>8192){await reader.cancel();return reply(413,{error:'REQUEST_TOO_LARGE'})}chunks.push(value)}}finally{reader.releaseLock()}const bytes=new Uint8Array(size);let off=0;for(const c of chunks){bytes.set(c,off);off+=c.byteLength}body=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes))}catch{return reply(400,{error:'INVALID_REQUEST'})}
 if(!body||typeof body!=='object'||Array.isArray(body)||Object.keys(body).sort().join(',')!=='accepted,interval,organizationId,plan,requestKey,seats'||body.accepted!==true||!uuid(body.organizationId)||!uuid(body.requestKey)||!['essential','professional','360'].includes(body.plan)||!['month','year'].includes(body.interval)||!Number.isSafeInteger(body.seats)||body.seats<5||body.seats>999)return reply(400,{error:'INVALID_REQUEST'});
 try{
  const actor=await authorize(body.organizationId);
  if(!actor||!uuid(actor.id))return reply(403,{error:'FORBIDDEN'});
  const store=createStore(env);if(!store)return reply(503,{error:'QA_CHECKOUT_UNAVAILABLE'});
  const {accepted,...selection}=body;
  const result=await start({env,stripe:createStripe(env.STRIPE_TEST_SECRET_KEY),store,actor:{id:actor.id},request:{...selection,consentVersion:'qa-v21-test-only-2026-11-26'},now});
  if(result?.testOnly!==true||result.grantsEntitlements!==false||result.liveCharge!==false||result.status!=='session_bound'||!/^https:\/\/checkout\.stripe\.com\/(?:c\/pay|g\/pay)\/cs_test_[A-Za-z0-9]+(?:[?#].*)?$/.test(result.url??''))return reply(503,{error:'QA_CHECKOUT_UNAVAILABLE'});
  return reply(200,{url:result.url,testOnly:true,grantsEntitlements:false});
 }catch(e){
  if(['QA_OPEN_ORDER_EXISTS','QA_ORDER_REVIEW_REQUIRED','QA_REQUEST_CONFLICT','QA_SESSION_CONFLICT'].includes(e?.message))return reply(409,{error:'QA_ORDER_REVIEW_REQUIRED'});
  return reply(503,{error:'QA_CHECKOUT_UNAVAILABLE'});
 }
}
