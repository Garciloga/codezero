/** QA-only signed HTTP ingress. Do not acknowledge a target paid event until it is durably reconciled. */
import {previewQaWebhook,qaWebhookBoundary} from './pricing-360-v21-webhook-preview.mjs';
import {persistVerifiedQaReceipt} from './pricing-360-v21-persistence.mjs';
const headers={'Cache-Control':'private, no-store, max-age=0'};
const reply=(status,reason)=>Response.json({reason,grantsEntitlements:false},{status,headers:status===503?{...headers,'Retry-After':'60'}:headers});
export async function receiveQaWebhook(req,{env,createStripe,loadOrder,executeCommitted}){
 if(!qaWebhookBoundary(env))return reply(404,'QA_WEBHOOK_DISABLED');
 if(req.method!=='POST')return reply(405,'METHOD_NOT_ALLOWED');
 const signature=req.headers.get('stripe-signature');
 if(!signature||signature.length>8192)return reply(400,'INVALID_SIGNATURE_HEADER');
 const declared=req.headers.get('content-length');
 if(declared!==null&&(!/^\d+$/.test(declared)||Number(declared)>262144))return reply(413,'EVENT_TOO_LARGE');
 // Read bounded bytes without parsing or altering the signed UTF-8 payload.
 let rawBody;
 try{
  if(!req.body)return reply(400,'INVALID_EVENT_BODY');
  const reader=req.body.getReader(),chunks=[];let size=0;
  try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>262144){await reader.cancel();return reply(413,'EVENT_TOO_LARGE')}chunks.push(value)}}finally{reader.releaseLock()}
  const bytes=new Uint8Array(size);let offset=0;for(const c of chunks){bytes.set(c,offset);offset+=c.byteLength}
  rawBody=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(bytes);
 }catch{return reply(400,'INVALID_EVENT_BODY')}
 try{
  const stripe=createStripe(env.STRIPE_TEST_SECRET_KEY);
  const result=await previewQaWebhook({rawBody,signature,env,stripe,loadOrder});
  if(result.reason==='VERIFIED_PREVIEW_ONLY'){
   if(env.GARCILOGA_PRICING_V21_QA_PERSIST!=='1'||typeof executeCommitted!=='function')return reply(503,'QA_RECONCILIATION_NOT_ENABLED');
   const saved=await persistVerifiedQaReceipt(result,executeCommitted);
   return reply(200,saved.outcome==='duplicate'?'DUPLICATE':'RECORDED_TEST_PAYMENT');
  }
  // Only signed irrelevant events may be acknowledged. No invoice data or tenant IDs in response.
  if(result.reason==='UNHANDLED_EVENT_NO_WRITE'||result.reason==='UNRELATED_OR_ISOLATED')return reply(200,'IGNORED');
  return reply(result.status,result.reason);
 }catch{return reply(503,'QA_WEBHOOK_UNAVAILABLE')}
}
