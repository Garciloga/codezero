import {createAdminSupabase} from '../../../../../lib/admin';
import {notificationEmailSandboxEnabled} from '../../../../../lib/notification-email-policy.mjs';
import {parseNotificationReceipt,verifyNotificationReceiptSignature} from '../../../../../lib/notification-receipt-policy.mjs';
export const runtime='nodejs';
export const dynamic='force-dynamic';
const headers={'Cache-Control':'private, no-store'};
/** This internal endpoint accepts only explicitly signed LOCAL QA receipts, never provider webhooks. */
export async function POST(req:Request){
 if(!notificationEmailSandboxEnabled())return new Response(null,{status:404,headers});
 if(!(req.headers.get('content-type')??'').startsWith('application/json'))return new Response(null,{status:415,headers});
 const reader=req.body?.getReader();
 if(!reader)return new Response(null,{status:400,headers});
 const chunks:Uint8Array[]=[];
 let size=0;
 try{
  while(true){
   const {done,value}=await reader.read();
   if(done)break;
   size+=value.length;
   if(size>4096){await reader.cancel();return new Response(null,{status:413,headers});}
   chunks.push(value);
  }
 }catch{return new Response(null,{status:400,headers});}
 const bytes=new Uint8Array(size);let cursor=0;
 for(const chunk of chunks){bytes.set(chunk,cursor);cursor+=chunk.length;}
 let raw:string;
 try{raw=new TextDecoder('utf-8',{fatal:true}).decode(bytes);}catch{return new Response(null,{status:400,headers});}
 const authentic=verifyNotificationReceiptSignature({
  rawBody:raw,timestamp:req.headers.get('x-garciloga-receipt-timestamp')??'',
  signature:req.headers.get('x-garciloga-receipt-signature')??'',
  secret:process.env.CODEZERO_NOTIFICATION_RECEIPT_SECRET??''
 });
 if(!authentic)return new Response(null,{status:401,headers});
 let parsed:unknown;
 try{parsed=JSON.parse(raw);}catch{return new Response(null,{status:400,headers});}
 const receipt=parseNotificationReceipt(parsed);
 if(!receipt)return new Response(null,{status:400,headers});
 try{
  const {data,error}=await createAdminSupabase().rpc('record_notification_email_receipt',{
   p_event_id:receipt.eventId,p_provider_id:receipt.providerId,p_status:receipt.status
  });
  if(error)return Response.json({error:'RECEIPT_UNAVAILABLE'},{status:503,headers});
  return Response.json({recorded:data===true},{status:202,headers});
 }catch{return Response.json({error:'RECEIPT_UNAVAILABLE'},{status:503,headers});}
}
