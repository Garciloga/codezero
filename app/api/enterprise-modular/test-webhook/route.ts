import Stripe from 'stripe';
import {
 enterpriseTestWebhookEnabled,handleVerifiedEnterpriseTestEvent
} from '../../../../lib/enterprise-test-webhook-server';

export const runtime='nodejs';
export const dynamic='force-dynamic';
const noStore={'Cache-Control':'private, no-store, max-age=0'} as const;
const reject=(status:number,error:string)=>
 Response.json({error},{status,headers:noStore});

/**
 * Dedicated webhook for Stripe TEST only. The production billing webhook
 * at /api/stripe/webhook is left completely unchanged.
 *
 * No browser auth/Origin needed: STRIPE-SIGNATURE covers the raw request.
 * An event never issues seats, entitlements, refunds or subscriptions.
 */
export async function POST(req:Request){
 if(!enterpriseTestWebhookEnabled())return reject(404,'TEST_WEBHOOK_DISABLED');
 const signature=req.headers.get('stripe-signature');
 const key=process.env.STRIPE_TEST_SECRET_KEY;
 const secret=process.env.STRIPE_TEST_WEBHOOK_SECRET;
 if(!signature||!key?.startsWith('sk_test_')||!secret?.startsWith('whsec_'))
  return reject(400,'TEST_WEBHOOK_AUTH_REQUIRED');
 const length=Number(req.headers.get('content-length')??'0');
 if(!Number.isFinite(length)||length>262144)return reject(413,'EVENT_TOO_LARGE');
 let raw:string;
 try{
  raw=await req.text();
  if(Buffer.byteLength(raw,'utf8')>262144)return reject(413,'EVENT_TOO_LARGE');
 }catch{return reject(400,'INVALID_EVENT_BODY');}
 const stripe=new Stripe(key);
 let event:Stripe.Event;
 try{
  event=stripe.webhooks.constructEvent(raw,signature,secret);
 }catch{return reject(400,'INVALID_STRIPE_SIGNATURE');}
 if(event.livemode)return reject(400,'LIVE_EVENT_FORBIDDEN');
 try{
  const result=await handleVerifiedEnterpriseTestEvent(stripe,event);
  return Response.json(result,{headers:noStore});
 }catch{
  // Do not acknowledge failed verification/persistence as success. Stripe
  // can retry, and the local unique keys ensure receipts remain idempotent.
  return new Response('TEST_EVENT_NOT_RECONCILED',{
   status:503,headers:{...noStore,'Retry-After':'60'}
  });
 }
}
