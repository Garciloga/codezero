import Stripe from 'stripe';
import {
 enterpriseQaPostAmendmentRenewalWebhookEnabled,
 handleVerifiedQaPostAmendmentRenewalEvent
} from '../../../../lib/enterprise-qa-post-amendment-renewal-webhook-server';

export const runtime='nodejs';
export const dynamic='force-dynamic';
const headers={'Cache-Control':'private, no-store, max-age=0'} as const;
const fail=(status:number,code:string)=>
 Response.json({error:code},{status,headers});
/**
 * Independent signed TEST invoice.paid endpoint for yearly cycles AFTER
 * a verified seat increase. Not a Live or original Checkout handler.
 * POST is authenticated exclusively by Stripe's raw-body signature.
 */
export async function POST(req:Request){
 if(!enterpriseQaPostAmendmentRenewalWebhookEnabled())
  return fail(404,'QA_POST_RENEWAL_WEBHOOK_DISABLED');
 const secret=process.env.STRIPE_TEST_POST_AMENDMENT_RENEWAL_WEBHOOK_SECRET;
 const key=process.env.STRIPE_TEST_SECRET_KEY;
 const signature=req.headers.get('stripe-signature');
 if(!signature||!secret?.startsWith('whsec_')||!key?.startsWith('sk_test_'))
  return fail(400,'QA_POST_RENEWAL_WEBHOOK_SIGNATURE_REQUIRED');
 const size=Number(req.headers.get('content-length')??'0');
 if(!Number.isSafeInteger(size)||size<0||size>262144)
  return fail(413,'QA_POST_RENEWAL_WEBHOOK_BODY_TOO_LARGE');
 let body:string;
 try{
  body=await req.text();
  if(Buffer.byteLength(body,'utf8')>262144)
   return fail(413,'QA_POST_RENEWAL_WEBHOOK_BODY_TOO_LARGE');
 }catch{return fail(400,'QA_POST_RENEWAL_INVALID_BODY');}
 const stripe=new Stripe(key);
 let event:Stripe.Event;
 try{event=stripe.webhooks.constructEvent(body,signature,secret);}
 catch{return fail(400,'QA_POST_RENEWAL_INVALID_STRIPE_SIGNATURE');}
 if(event.livemode)return fail(400,'QA_POST_RENEWAL_LIVE_FORBIDDEN');
 try{
  const result=await handleVerifiedQaPostAmendmentRenewalEvent(stripe,event);
  return Response.json(result,{headers});
 }catch{
  // Provider/read/ledger mismatch must be retried by Stripe. A payment
  // is NEVER acknowledged as recorded without an immutable DB receipt.
  return new Response('QA_POST_RENEWAL_NOT_RECONCILED',{
   status:503,headers:{...headers,'Retry-After':'60'}
  });
 }
}
