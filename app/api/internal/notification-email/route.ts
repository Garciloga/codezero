import {timingSafeEqual} from 'node:crypto';
import {notificationEmailEnabled} from '../../../../lib/notification-email-policy.mjs';
import {dispatchNotificationEmailBatch} from '../../../../lib/notification-email-server';

export const runtime='nodejs';
export const dynamic='force-dynamic';
const headers={'Cache-Control':'private, no-store'};
function sameSecret(supplied:string,expected:string|undefined){
 if(!expected||expected.length<32||supplied.length!==expected.length)return false;
 return timingSafeEqual(Buffer.from(supplied,'utf8'),Buffer.from(expected,'utf8'));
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
