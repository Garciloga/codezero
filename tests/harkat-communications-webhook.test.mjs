import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {parseHarkatResendReceipt} from '../lib/harkat/communications-resend-receipts.mjs';
import {createHarkatResendPayload} from '../lib/harkat/communications-email.mjs';

const job='934b75f5-5db1-4e6b-a5ee-70631fa3ef6e';
const mk=(type='email.delivered',data={})=>JSON.stringify({
 type,created_at:'2026-11-09T16:30:00.000Z',
 data:{email_id:'aaaa1111-bbbb-4333-8444-cccc5555dddd',
  from:'Isaac García <isaac.garciloga@garciloga.com>',
  to:['test@example.com'],
  tags:{harkat_job:job},
  ...data
 }
});
const parse=(body,id='msg_fixture_01')=>parseHarkatResendReceipt(id,body);
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');

test('Valid signed-body event maps single recipient and immutable Harkat job tag',()=>{
 const event=parse(mk());
 assert.deepEqual(event,{
  eventId:'msg_fixture_01',
  providerId:'aaaa1111-bbbb-4333-8444-cccc5555dddd',
  type:'email.delivered',
  occurredAt:'2026-11-09T16:30:00.000Z',
  email:'test@example.com',
  jobId:job,
  permanentBounce:false
 });
});
test('Reject unrelated sender, extra recipients, invalid IDs and non-email events',()=>{
 assert.equal(parse(mk('email.delivered',{from:'Another <billing@garciloga.com>'})),null);
 assert.equal(parse(mk('email.bounced',{to:['first@example.com','second@example.com']})),null);
 assert.equal(parse(mk('domain.created')),null);
 assert.equal(parse(mk('email.delivered',{email_id:''})),null);
 assert.equal(parse(mk('email.delivered',{to:['bad address']})),null);
 assert.equal(parse('not-json'),null);
 assert.equal(parse(mk(),'../../bad'),null);
});
test('Bounce is globally suppressible only for permanent classification',()=>{
 assert.equal(parse(mk('email.bounced',{bounce:{type:'Permanent'}})).permanentBounce,true);
 assert.equal(parse(mk('email.bounced',{bounce:{type:'Transient'}})).permanentBounce,false);
 assert.equal(parse(mk('email.complained')).type,'email.complained');
 assert.equal(parse(mk('email.suppressed')).type,'email.suppressed');
});
test('Email transport includes job correlation tag without changing sender',()=>{
 const p=createHarkatResendPayload({
  jobId:job,to:'test@example.com',subject:'Consulta',body:'Hola, buenas tardes.',
  category:'service_notice'
 });
 assert.deepEqual(p.tags,[{name:'harkat_job',value:job}]);
 assert.ok(p.from.includes('isaac.garciloga@garciloga.com'));
 assert.throws(()=>createHarkatResendPayload({
  jobId:'../non-uuid',to:'test@example.com',subject:'Consulta',
  body:'Hola',category:'service_notice'
 }),/INVALID_DELIVERY_JOB/);
});
test('Existing signed webhook reused, and Harkat processing gated without affecting notifications',()=>{
 const route=read('app/api/webhooks/resend/route.ts');
 const sql=read('supabase/migrations/20261110202000_harkat_communications_webhook_receipts.sql');
 assert.match(route,/verifyResendWebhook\(secret,headers,body\)/);
 assert.match(route,/notify_delivery_event/);
 assert.match(route,/HARKAT_WEBHOOK_RECEIPTS_ENABLED==='1'/);
 assert.match(route,/parseHarkatResendReceipt/);
 assert.match(route,/harkat_record_resend_receipt/);
 assert.match(sql,/webhook_event_id text primary key/);
 assert.match(sql,/enable row level security/);
 assert.match(sql,/revoke all on public\.harkat_communication_delivery_receipts/);
 assert.match(sql,/p_permanent_bounce/);
 assert.match(sql,/ON CONFLICT/i);
 assert.match(sql,/marketing_opt_out_at/);
 assert.match(sql,/p_job is not null/);
});
