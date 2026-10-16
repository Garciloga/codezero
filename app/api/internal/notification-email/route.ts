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
 const expectedBytes=Buffer.from(expected,'utf8');
 const suppliedBytes=Buffer.from(supplied,'utf8');
 if(expectedBytes.length<32||suppliedBytes.length!==expectedBytes.length
  ||!timingSafeEqual(suppliedBytes,expectedBytes))
  return new Response(null,{status:401,headers});
 try{return Response.json({ok:true,...await dispatchNotificationEmailBatch()},{headers});}
 catch{return Response.json({ok:false,error:'EMAIL_QUEUE_UNAVAILABLE'},{status:503,headers});}
}
