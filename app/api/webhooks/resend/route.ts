import {createAdminSupabase} from '../../../../lib/admin';
import {observeOperation} from '../../../../lib/operation-observability';
import {verifyResendWebhook,parseResendEvent} from '../../../../lib/ops';
import {parseHarkatResendReceipt} from '../../../../lib/harkat/communications-resend-receipts.mjs';
import {HARKAT_REPLY_TO} from '../../../../lib/harkat/communications-email.mjs';

/** Shared Resend endpoint: verify the raw payload ONCE; leave existing
 * transactional notifications unaffected when Harkat receipts are disabled.
 */
async function handle(req:Request){
 const secret=process.env.RESEND_WEBHOOK_SECRET;
 if(!secret)return new Response('Not configured',{status:503});
 const length=Number(req.headers.get('content-length')??'0');
 if(length>65536)return new Response(null,{status:413});
 const body=await req.text();
 if(body.length>65536)return new Response(null,{status:413});
 const headers={
  id:req.headers.get('svix-id'),
  timestamp:req.headers.get('svix-timestamp'),
  signature:req.headers.get('svix-signature')
 };
 if(!verifyResendWebhook(secret,headers,body))
  return new Response('Invalid signature',{status:400});
 const admin=createAdminSupabase();
 const existing=parseResendEvent(headers.id!,body);
 if(existing){
  const result=await admin.rpc('notify_delivery_event',{
   p_event_id:existing.event_id,p_provider_id:existing.provider_id,
   p_type:existing.type,p_occurred:existing.occurred_at
  });
  // Do not hide a failure in the already existing notification pipeline.
  if(result.error)return new Response('Retry',{status:503});
 }
 let matchedHarkat=false;
 if(process.env.HARKAT_WEBHOOK_RECEIPTS_ENABLED==='1'){
  const receipt=parseHarkatResendReceipt(headers.id!,body);
  if(receipt){
   const result=await admin.rpc('harkat_record_resend_receipt',{
    p_event_id:receipt.eventId,p_provider_id:receipt.providerId,
    p_email:receipt.email,p_type:receipt.type,p_occurred:receipt.occurredAt,
    p_job:receipt.jobId,p_permanent_bounce:receipt.permanentBounce
   });
   // A 503 gives Resend a chance to replay an authenticated event.
   if(result.error)return new Response('Retry',{status:503});
   matchedHarkat=result.data===true;
   // An owner self-test is separate from a commercial delivery job.
   // Only the corporate mailbox or a signed test ID can match the
   // additional table. The service ignores unrelated provider messages.
   if(receipt.testId||receipt.email===HARKAT_REPLY_TO){
    const testResult=await admin.rpc('harkat_record_resend_test_receipt',{
     p_event_id:receipt.eventId,p_provider_id:receipt.providerId,
     p_email:receipt.email,p_type:receipt.type,p_occurred:receipt.occurredAt,
     p_test_id:receipt.testId??null
    });
    if(testResult.error)return new Response('Retry',{status:503});
    matchedHarkat=matchedHarkat||testResult.data===true;
   }
  }
 }
 return Response.json({
  received:Boolean(existing||matchedHarkat),
  ignored:!existing&&!matchedHarkat
 });
}
export const POST=observeOperation('webhook',handle,false);
