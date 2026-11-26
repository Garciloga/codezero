import Stripe from 'stripe';
import {commercialActor} from '../../../../../lib/commercial-route-auth';
import {createAdminSupabase} from '../../../../../lib/admin';
import {liveCustomerSetupConfigured,setupLiveCustomer} from '../../../../../lib/commercial/pricing-360-v21-live-customer.mjs';
import {liveCheckoutConfigured,startLiveCheckout} from '../../../../../lib/commercial/pricing-360-v21-live-checkout.mjs';

export const runtime='nodejs';
const reply=(status:number,body:unknown)=>Response.json(body,{status,headers:{'Cache-Control':'private, no-store'}});

export async function POST(request:Request) {
  if (!liveCheckoutConfigured(process.env)) return reply(404,{error:'V21_CHECKOUT_DISABLED'});
  if (request.headers.get('origin')!=='https://garciloga.com') return reply(403,{error:'FORBIDDEN'});
  if (!/^application\/json(?:\s*;|$)/i.test(request.headers.get('content-type')??'')) return reply(415,{error:'JSON_REQUIRED'});
  const reader=request.body?.getReader();
  if (!reader) return reply(400,{error:'INVALID_SELECTION'});
  let body;
  try {
    const bytes=new Uint8Array(2048);
    let length=0;
    while (true) {
      const {done,value}=await reader.read();
      if (done) break;
      if (length+value.length>bytes.length) {
        await reader.cancel();
        return reply(413,{error:'REQUEST_TOO_LARGE'});
      }
      bytes.set(value,length);
      length+=value.length;
    }
    body=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes.subarray(0,length)));
  } catch {
    return reply(400,{error:'INVALID_SELECTION'});
  } finally {
    reader.releaseLock();
  }
  try {
    const actor=await commercialActor(request,body?.organizationId,true,true);
    if ('error' in actor) return actor.error;
    const key=process.env.STRIPE_SECRET_KEY;
    if (!key) return reply(503,{error:'V21_CHECKOUT_UNAVAILABLE'});
    const admin=createAdminSupabase();
    const stripe=new Stripe(key,{maxNetworkRetries:1,timeout:10000});
    const now=Math.floor(Date.now()/1000);
    if (body.action==='setup_billing') {
      if (!liveCustomerSetupConfigured(process.env)) return reply(404,{error:'V21_CUSTOMER_SETUP_DISABLED'});
      if (Object.keys(body).sort().join(',')!=='action,organizationId,postalCode') return reply(400,{error:'INVALID_SELECTION'});
      const result=await setupLiveCustomer({
        env:process.env,stripe,actor:{id:actor.user.id},organizationId:actor.org,postalCode:body.postalCode,now,
        store:{
          reserve:async input=>{
            const {data,error}=await admin.rpc('pricing_v21_live_customer_reserve',{
              p_org:actor.org,p_actor:actor.user.id,p_postal:input.postalCode,
            });
            if (error) throw Error(error.message==='V21_CUSTOMER_REVIEW_REQUIRED'?error.message:'V21_RESERVE_UNAVAILABLE');
            return data;
          },
          bind:async input=>{
            const {data,error}=await admin.rpc('pricing_v21_live_customer_bind',{
              p_org:actor.org,p_actor:actor.user.id,p_setup:input.setupId,p_customer:input.customerId,
            });
            if (error) throw Error(error.message==='V21_CUSTOMER_REVIEW_REQUIRED'?error.message:'V21_BIND_UNAVAILABLE');
            return data;
          },
        },
      });
      return reply(200,result);
    }
    const result=await startLiveCheckout({
      env:process.env,stripe,actor:{id:actor.user.id},selection:body,now,
      store:{
        reserve:async x=>{
          const {data,error}=await admin.rpc('pricing_v21_live_checkout_reserve',{
            p_org:actor.org,p_actor:actor.user.id,p_request:x.requestKey,p_plan:x.plan,
            p_interval:x.interval,p_seats:x.seats,p_consent:x.consentVersion,
          });
          if (error) throw Error(['V21_ORDER_REVIEW_REQUIRED','V21_ORDER_EXPIRED'].includes(error.message)?error.message:'V21_RESERVE_UNAVAILABLE');
          return data;
        },
        bind:async x=>{
          const {data,error}=await admin.rpc('pricing_v21_live_checkout_bind',{
            p_order:x.orderId,p_org:actor.org,p_actor:actor.user.id,p_session:x.sessionId,
          });
          if (error) throw Error(error.message==='V21_ORDER_REVIEW_REQUIRED'?error.message:'V21_BIND_UNAVAILABLE');
          return data;
        },
      },
    });
    return reply(200,result);
  } catch(error) {
    if (error instanceof Error && ['V21_INVALID_SELECTION','V21_CUSTOMER_INPUT_INVALID'].includes(error.message)) return reply(400,{error:'INVALID_SELECTION'});
    if (error instanceof Error && error.message==='V21_ORDER_EXPIRED') return reply(410,{error:error.message});
    if (error instanceof Error && ['V21_ORDER_REVIEW_REQUIRED','V21_CUSTOMER_REVIEW_REQUIRED'].includes(error.message)) return reply(409,{error:error.message});
    return reply(503,{error:'V21_CHECKOUT_UNAVAILABLE'});
  }
}
