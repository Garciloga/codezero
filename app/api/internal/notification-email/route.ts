import {timingSafeEqual} from 'node:crypto';
import {notificationEmailEnabled} from '../../../../lib/notification-email-policy.mjs';
import {dispatchNotificationEmailBatch} from '../../../../lib/notification-email-server';

export const runtime='nodejs';
export const dynamic='force-dynamic';
const headers={'Cache-Control':'private, no-store'};
// Compare UTF-8 bytes: string length differs from byte length for non-ASCII input.
function sameSecret(supplied:string,expected:string|undefined){
 const expectedBytes=Buffer.from(expected||'','utf8');
 const suppliedBytes=Buffer.from(supplied,'utf8');
 return expectedBytes.length>=32&&suppliedBytes.length===expectedBytes.length
  &&timingSafeEqual(suppliedBytes,expectedBytes);
}
async function dispatch(){
 try{return Response.json({ok:true,...await dispatchNotificationEmailBatch()},{headers});}
 catch{return Response.json({ok:false,error:'EMAIL_QUEUE_UNAVAILABLE'},{status:503,headers});}
}
/** Operator or external scheduler: secret travels in a header, never in the query string. */
export async function POST(req:Request){
 if(!notificationEmailEnabled())return new Response(null,{status:404,headers});
 if(!sameSecret(req.headers.get('x-garciloga-job-secret')||'',process.env.CODEZERO_NOTIFICATION_JOB_SECRET))
  return new Response(null,{status:401,headers});
 return dispatch();
}
/** Vercel Cron sends GET with `Authorization: Bearer $CRON_SECRET`. */
export async function GET(req:Request){
 if(!notificationEmailEnabled())return new Response(null,{status:404,headers});
 const auth=req.headers.get('authorization')||'';
 if(!auth.startsWith('Bearer ')||!sameSecret(auth.slice(7),process.env.CRON_SECRET))
  return new Response(null,{status:401,headers});
 return dispatch();
}
