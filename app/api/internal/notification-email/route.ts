import {timingSafeEqual} from 'node:crypto';
import {notificationEmailSandboxEnabled} from '../../../../lib/notification-email-policy.mjs';
import {dispatchNotificationEmailBatch} from '../../../../lib/notification-email-server';

export const runtime='nodejs';
export const dynamic='force-dynamic';
const headers={'Cache-Control':'private, no-store'};
export async function POST(req:Request){
 if(!notificationEmailSandboxEnabled())return new Response(null,{status:404,headers});
 const expected=process.env.CODEZERO_NOTIFICATION_JOB_SECRET||'';
 const supplied=req.headers.get('x-garciloga-job-secret')||'';
 if(expected.length<32||supplied.length!==expected.length
  ||!timingSafeEqual(Buffer.from(supplied,'utf8'),Buffer.from(expected,'utf8')))
  return new Response(null,{status:401,headers});
 try{return Response.json({ok:true,...await dispatchNotificationEmailBatch()},{headers});}
 catch{return Response.json({ok:false,error:'EMAIL_QUEUE_UNAVAILABLE'},{status:503,headers});}
}
