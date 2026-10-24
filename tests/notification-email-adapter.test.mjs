import test from 'node:test';
import assert from 'node:assert/strict';
import {sendNotificationEmail} from '../lib/notification-email-adapters.mjs';
const job={id:'123e4567-e89b-42d3-a456-426614174000',recipient:'qa@example.test',subject:'Garciloga · Aviso',text:'Aviso seguro'};
const env={CODEZERO_NOTIFICATION_EMAIL:'1',CODEZERO_ENVIRONMENT:'sandbox',NEXT_PUBLIC_SUPABASE_URL:'http://127.0.0.1:54321',CODEZERO_NOTIFICATION_ALLOWED_EMAILS:'qa@example.test'};
test('dry run makes no external network requests',async()=>{
 let called=0;
 assert.deepEqual(await sendNotificationEmail(job,{env,fetchImpl:()=>{called++;throw Error('network')}}),{status:'simulated'});
 assert.equal(called,0);
});
test('production, invalid recipient and injection fail closed',async()=>{
 await assert.rejects(()=>sendNotificationEmail(job,{env:{...env,VERCEL_ENV:'production'}}),/EMAIL_DISABLED/);
 await assert.rejects(()=>sendNotificationEmail({...job,recipient:'client@elsewhere.test'},{env}),/RECIPIENT_DENIED/);
 await assert.rejects(()=>sendNotificationEmail({...job,subject:'a\r\nBcc:bad'},{env}),/INVALID_TEMPLATE/);
});
test('provider activation is separately approved',async()=>{
 await assert.rejects(()=>sendNotificationEmail(job,{env:{...env,CODEZERO_NOTIFICATION_SEND_MODE:'resend'}}),/PROVIDER_DISABLED/);
});
test('Resend adapter supports injected mock and stable deduplication header',async()=>{
 const safe={...env,CODEZERO_NOTIFICATION_SEND_MODE:'resend',CODEZERO_NOTIFICATION_SENDING_APPROVED:'1',RESEND_API_KEY:'mock',CODEZERO_NOTIFICATION_FROM:'qa@example.test'};
 let called=0;
 const fetchImpl=async(url,options)=>{called++;assert.equal(url,'https://api.resend.com/emails');assert.equal(options.headers['Idempotency-Key'],'garciloga-notice-'+job.id);return {ok:true,json:async()=>({id:'provider-mock-id'})};};
 const response=await sendNotificationEmail(job,{env:safe,fetchImpl});
 assert.deepEqual(response,{status:'accepted',providerId:'provider-mock-id'});
 assert.equal(called,1);
 await assert.rejects(()=>sendNotificationEmail(job,{env:safe,fetchImpl:async()=>({ok:true,json:async()=>({})})}),/PROVIDER_UNCERTAIN/);
 await assert.rejects(()=>sendNotificationEmail(job,{env:safe,fetchImpl:async()=>({ok:true,json:async()=>({id:'short'})})}),/PROVIDER_UNCERTAIN/);
 await assert.rejects(()=>sendNotificationEmail(job,{env:safe,fetchImpl:async()=>({ok:true,json:async()=>({id:'../unsafe/payload'})})}),/PROVIDER_UNCERTAIN/);
});

test('provider quarantines ambiguous 5xx and retries only explicit 429 rate limits',async()=>{
 const safe={...env,CODEZERO_NOTIFICATION_SEND_MODE:'resend',CODEZERO_NOTIFICATION_SENDING_APPROVED:'1',RESEND_API_KEY:'mock',CODEZERO_NOTIFICATION_FROM:'qa@example.test'};
 for(const code of [400,401,403,422]){
  await assert.rejects(()=>sendNotificationEmail(job,{env:safe,fetchImpl:async()=>({ok:false,status:code})}),/PROVIDER_PERMANENT/);
 }
 await assert.rejects(()=>sendNotificationEmail(job,{env:safe,fetchImpl:async()=>({ok:false,status:429})}),/PROVIDER_TEMPORARY/);
 for(const code of [408,425,500,502,503]){
  await assert.rejects(()=>sendNotificationEmail(job,{env:safe,fetchImpl:async()=>({ok:false,status:code})}),/PROVIDER_UNCERTAIN/);
 }
});
