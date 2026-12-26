import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {sendApprovedHarkatMessage} from '../lib/harkat/communications-resend-adapter.mjs';
import {parseHarkatResendReceipt} from '../lib/harkat/communications-resend-receipts.mjs';

const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const testId='934b75f5-5db1-4e6b-a5ee-70631fa3ef6e';
const providerId='aaaa1111-bbbb-4333-8444-cccc5555dddd';
const mail={
 authorization:'verified',jobId:testId,testId,
 to:'isaac.garciloga@garciloga.com',subject:'Comprobación de mensaje corporativo',
 body:'Hola, este correo contiene una imagen y un archivo.\n[[imagen:img-qa-inline]]\nSaludos.',
 category:'service_notice',
 attachments:[
  {filename:'imagen.png',mime_type:'image/png',is_inline:true,content_id:'img-qa-inline',base64:'aGVsbG8='},
  {filename:'nota.txt',mime_type:'text/plain',is_inline:false,content_id:null,base64:'bm90YQ=='}
 ]
};

test('Harkat self-test creates exactly one individually addressed provider request with CID and attachments',async()=>{
 let outgoing;
 const response=await sendApprovedHarkatMessage(mail,{
  env:{RESEND_API_KEY:'fake-test-not-a-credential',HARKAT_EMAIL_SEND_MODE:'resend',HARKAT_EMAIL_SENDING_APPROVED:'1'},
  fetchImpl:async (_url,req)=>{
   outgoing=JSON.parse(req.body);
   return {ok:true,json:async()=>({id:providerId})};
  }
 });
 assert.equal(response.providerId,providerId);
 assert.equal(outgoing.to.length,1);
 assert.equal(outgoing.to[0],'isaac.garciloga@garciloga.com');
 assert.deepEqual(outgoing.reply_to,['isaac.garciloga@garciloga.com']);
 assert.deepEqual(outgoing.tags,[{name:'harkat_test',value:testId}]);
 assert.ok(outgoing.html.includes('src="cid:img-qa-inline"'));
 assert.equal(outgoing.attachments.length,2);
 assert.equal(outgoing.attachments[0].content_id,'img-qa-inline');
 assert.equal(outgoing.attachments[0].content_type,'image/png');
 assert.equal(outgoing.attachments[1].content_type,'text/plain');
 assert.equal(outgoing.headers,undefined);
});

test('Signed webhook parser correlates test ID and does not confuse test with commercial job',()=>{
 const body=JSON.stringify({
  type:'email.delivered',created_at:'2026-11-09T19:00:00.000Z',
  data:{email_id:providerId,to:['isaac.garciloga@garciloga.com'],
   from:'Isaac García <isaac.garciloga@garciloga.com>',
   tags:{harkat_test:testId}}
 });
 const r=parseHarkatResendReceipt('msg_qa_test_delivery',body);
 assert.equal(r.testId,testId);
 assert.equal(r.jobId,null);
 assert.equal(r.type,'email.delivered');
 assert.equal(r.providerId,providerId);
});

test('Test message handler refuses unsigned requests and preserves early receipt proof',()=>{
 const webhook=read('app/api/webhooks/resend/route.ts');
 const route=read('app/api/admin/crm/comunicaciones/prueba/route.ts');
 const sql=read('supabase/migrations/20261110210000_harkat_test_delivery_receipts.sql');
 assert.match(webhook,/verifyResendWebhook\(secret,headers,body\)/);
 assert.match(webhook,/harkat_record_resend_test_receipt/);
 assert.match(webhook,/HARKAT_WEBHOOK_RECEIPTS_ENABLED/);
 assert.match(route,/testId:jobId/);
 assert.match(route,/renderHarkatEmail/);
 assert.match(route,/\.eq\('state','reserved'\)/);
 assert.match(sql,/webhook_event_id text primary key/);
 assert.match(sql,/TEST_EVENT_ID_CONFLICT/);
 assert.match(sql,/delivery_state/);
 assert.match(sql,/revoke all on public\.harkat_communication_test_receipts from public,anon,authenticated/);
});

test('Read-only HTML preview uses same safe renderer, private images and a sandbox',()=>{
 const page=read('app/admin/crm/comunicaciones/[id]/page.tsx');
 assert.match(page,/renderHarkatEmail/);
 assert.match(page,/createSignedUrl/);
 assert.match(page,/sandbox=""/);
 assert.match(page,/referrerPolicy="no-referrer"/);
 assert.match(page,/Comprobantes de pruebas a mi correo/);
 assert.match(page,/harkat_communication_test_sends/);
});
