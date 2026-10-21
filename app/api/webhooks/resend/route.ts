import {createAdminSupabase} from '../../../../lib/admin';
import {observeOperation} from '../../../../lib/operation-observability';
import {verifyResendWebhook,parseResendEvent} from '../../../../lib/ops';
/** Delivery tracking (F8). Unsigned or stale requests are rejected before any database access. */
async function handle(req:Request){
 const secret=process.env.RESEND_WEBHOOK_SECRET;if(!secret)return new Response('Not configured',{status:503});
 const length=Number(req.headers.get('content-length')??'0');if(length>65536)return new Response(null,{status:413});
 const body=await req.text();if(body.length>65536)return new Response(null,{status:413});
 const headers={id:req.headers.get('svix-id'),timestamp:req.headers.get('svix-timestamp'),signature:req.headers.get('svix-signature')};
 if(!verifyResendWebhook(secret,headers,body))return new Response('Invalid signature',{status:400});
 const event=parseResendEvent(headers.id!,body);if(!event)return Response.json({ignored:true});
 const r=await createAdminSupabase().rpc('notify_delivery_event',{p_event_id:event.event_id,p_provider_id:event.provider_id,p_type:event.type,p_occurred:event.occurred_at});
 // A 5xx makes Resend retry later; the event id keeps the retry idempotent.
 if(r.error)return new Response('Retry',{status:503});
 return Response.json({received:true,result:r.data});
}
export const POST=observeOperation('webhook',handle,false);
