import test from 'node:test';
import assert from 'node:assert/strict';
import {sendApprovedHarkatMessage} from '../lib/harkat/communications-resend-adapter.mjs';

const jobId='11111111-2222-4333-8444-555555555555';
const data={jobId,authorization:'verified',to:'cliente@example.com',subject:'Seguimiento',
 body:'Hola, esta es una prueba del modelo de entrega.',category:'service_notice',attachments:[]};

test('Harkat provider remains disabled by default (no accidental provider calls)',async()=>{
 let count=0;
 await assert.rejects(sendApprovedHarkatMessage(data,{env:{},fetchImpl:async()=>{count++;return {ok:true};}}),/DISABLED/);
 assert.equal(count,0);
});
test('An unapproved job never reaches Resend, even with an API key',async()=>{
 let count=0;
 await assert.rejects(sendApprovedHarkatMessage({...data,authorization:'unverified'},{
  env:{HARKAT_EMAIL_SEND_MODE:'resend',HARKAT_EMAIL_SENDING_APPROVED:'1',RESEND_API_KEY:'test'},
  fetchImpl:async()=>{count++;return {ok:true};}
 }),/NOT_AUTHORIZED/);
 assert.equal(count,0);
});
test('Authenticated backend payload uses correct From, Reply-To and idempotency',async()=>{
 let payload;
 const r=await sendApprovedHarkatMessage(data,{
  env:{HARKAT_EMAIL_SEND_MODE:'resend',HARKAT_EMAIL_SENDING_APPROVED:'1',RESEND_API_KEY:'dummy-test-key'},
  fetchImpl:async (_url,req)=>{
   payload={headers:req.headers,body:JSON.parse(req.body)};
   return {ok:true,json:async()=>({id:'provider-test-id'})};
  }
 });
 assert.deepEqual(r,{accepted:true,providerId:'provider-test-id'});
 assert.equal(payload.body.from,'Isaac García <isaac.garciloga@garciloga.com>');
 assert.deepEqual(payload.body.reply_to,['isaac.garciloga@garciloga.com']);
 assert.equal(payload.headers['Idempotency-Key'],'harkat-'+jobId);
});
