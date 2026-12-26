import {timingSafeEqual} from 'node:crypto';
import {NextResponse} from 'next/server';
import {parseVerifiedHarkatReply} from '../../../../lib/harkat/communications-pipeline.mjs';
import {createAdminSupabase} from '../../../../lib/admin';
import {processHarkatEmailBatch} from '../../../../lib/harkat/communications-delivery-server';

export const dynamic='force-dynamic';
export const maxDuration=60;
const authorized=(authorization:string|null,secret:string|undefined)=>{
 if(!secret||secret.length<32||!authorization?.startsWith('Bearer '))return false;
 const provided=Buffer.from(authorization.slice(7));
 const expected=Buffer.from(secret);
 return provided.length===expected.length&&timingSafeEqual(provided,expected);
};
/** Private worker endpoint. Not a Vercel cron by default and not accessible
 * with a normal user session or from the Harkat browser interface.
 */
export async function POST(req:Request){
 const token=req.headers.get('authorization');
 const deliveryWorker=authorized(token,process.env.HARKAT_DELIVERY_CRON_SECRET);
 const replyWorker=authorized(token,process.env.HARKAT_REPLY_INGEST_SECRET);
 if(!deliveryWorker&&!replyWorker)return new Response(null,{status:404});
 // Ingestion is a separate, disabled-by-default integration port for the
 // authenticated Zoho mailbox worker, not a public inbound email endpoint.
 if(Number(req.headers.get('content-length')??'0')>4096)return new Response(null,{status:413});
 const body=await req.text();
 if(body.length>4096)return new Response(null,{status:413});
 let payload:Record<string,unknown>={};
 try{if(body)payload=JSON.parse(body);}catch{return new Response(null,{status:400});}
 if(payload?.action==='record_reply'){
  if(!replyWorker||process.env.HARKAT_REPLY_INGEST_ENABLED!=='1')return new Response(null,{status:404});
  const reply=parseVerifiedHarkatReply(payload.reply);
  if(!reply)return new Response(null,{status:400});
  const saved=await createAdminSupabase().rpc('harkat_record_verified_reply',reply);
  if(saved.error)return new Response('Retry',{status:503});
  return NextResponse.json({recorded:saved.data===true},{headers:{'Cache-Control':'private, no-store'}});
 }
 if(payload?.action&&payload.action!=='dispatch')return new Response(null,{status:400});
 if(!deliveryWorker)return new Response(null,{status:404});
 if(process.env.HARKAT_BULK_SEND_ENABLED!=='1')
  return new Response('Delivery disabled',{status:503});
 try{
  const result=await processHarkatEmailBatch();
  return NextResponse.json(result,{headers:{'Cache-Control':'private, no-store'}});
 }catch{
  return NextResponse.json({error:'DELIVERY_UNAVAILABLE'},{status:503,
   headers:{'Cache-Control':'private, no-store'}});
 }
}
