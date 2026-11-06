import Stripe from 'stripe';
import {
 enterpriseQaSeatAmendmentWebhookEnabled,
 handleVerifiedQaSeatAmendmentEvent
} from '../../../../lib/enterprise-qa-seat-amendment-webhook-server';

export const runtime='nodejs';
export const dynamic='force-dynamic';
const noStore={'Cache-Control':'private, no-store, max-age=0'} as const;
const fail=(status:number,code:string)=>Response.json({error:code},{
 status,headers:noStore
});
/**
 * Stripe TEST signature only, dedicated to amendment evidence.
 * Never trusts a request body or browser session without Stripe signature.
 * No Stripe writes, real charges, subscription updates or entitlements.
 */
export async function POST(req:Request){
 if(!enterpriseQaSeatAmendmentWebhookEnabled())
  return fail(404,'QA_SEAT_AMENDMENT_WEBHOOK_DISABLED');
 const signature=req.headers.get('stripe-signature');
 const secret=process.env.STRIPE_TEST_SEAT_AMENDMENT_WEBHOOK_SECRET;
 const key=process.env.STRIPE_TEST_SECRET_KEY;
 if(!signature||!secret?.startsWith('whsec_')||!key?.startsWith('sk_test_'))
  return fail(400,'QA_SEAT_AMENDMENT_WEBHOOK_AUTH_REQUIRED');
 const length=Number(req.headers.get('content-length')??'0');
 if(!Number.isFinite(length)||length>262144)return fail(413,'EVENT_TOO_LARGE');
 let raw:string;
 try{
  raw=await req.text();
  if(Buffer.byteLength(raw,'utf8')>262144)return fail(413,'EVENT_TOO_LARGE');
 }catch{return fail(400,'INVALID_EVENT_BODY');}
 const stripe=new Stripe(key);
 let event:Stripe.Event;
 try{event=stripe.webhooks.constructEvent(raw,signature,secret);}
 catch{return fail(400,'INVALID_STRIPE_SIGNATURE');}
 if(event.livemode)return fail(400,'LIVE_EVENT_FORBIDDEN');
 try{
  const result=await handleVerifiedQaSeatAmendmentEvent(stripe,event);
  return Response.json(result,{headers:noStore});
 }catch{
  // Retry on signed, relevant events whose provider or DB reconciliation
  // failed. The immutable event ID and invoice unique keys are idempotent.
  return new Response('QA_SEAT_AMENDMENT_EVENT_NOT_RECONCILED',{
   status:503,headers:{...noStore,'Retry-After':'60'}
  });
 }
}
