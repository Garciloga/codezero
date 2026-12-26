import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHarkatResendPayload,HARKAT_REPLY_TO} from '../lib/harkat/communications-email.mjs';
import {harkatUnsubscribeUrl} from '../lib/harkat/communications-unsubscribe.mjs';

const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const rid='934b75f5-5db1-4e6b-a5ee-70631fa3ef6e';
const secret={HARKAT_UNSUBSCRIBE_SECRET:'test-only-nonproduction-secret-with-more-than-32-characters'};
const unsubscribeUrl=harkatUnsubscribeUrl(rid,'https://garciloga.com',secret);

test('Marketing email includes visible footer and standards-based one-click unsubscribe headers',()=>{
 const payload=createHarkatResendPayload({
  to:'test@example.com',subject:'Novedades Garciloga',
  body:'Hola, aquí tienes novedades de nuestra suite.',
  category:'marketing',unsubscribeUrl
 });
 assert.ok(payload.html.includes('Cancelar suscripción'));
 assert.ok(payload.text.includes(unsubscribeUrl));
 assert.deepEqual(payload.reply_to,[HARKAT_REPLY_TO]);
 const oneClick=payload.headers['List-Unsubscribe'];
 assert.match(oneClick,/^<https:\/\/garciloga\.com\/api\/comunicaciones\/baja\/one-click\?rid=/);
 assert.ok(oneClick.includes('token='));
 assert.equal(payload.headers['List-Unsubscribe-Post'],'List-Unsubscribe=One-Click');
 assert.equal(payload.tags,undefined);
});
test('Product updates require unsubscribe and keep mail looking like normal human correspondence',()=>{
 const payload=createHarkatResendPayload({
  to:'test@example.com',subject:'Actualización',
  body:'Hola, queremos compartir un cambio en el producto.',
  category:'product_update',unsubscribeUrl
 });
 assert.ok(payload.headers['List-Unsubscribe']);
 assert.ok(!payload.html.includes('pixel'));
 assert.ok(!payload.html.includes('banner'));
});
test('Operational notices do not get misleading bulk marketing unsubscribe headers',()=>{
 const payload=createHarkatResendPayload({
  to:'test@example.com',subject:'Incidente de servicio',
  body:'Hola, identificamos una incidencia y estamos trabajando.',
  category:'critical_incident'
 });
 assert.equal(payload.headers,undefined);
 assert.equal(payload.text.includes('Cancelar suscripción'),false);
});
test('Invalid or unrelated unsubscribe URLs never generate compliant-looking marketing mail',()=>{
 assert.throws(()=>createHarkatResendPayload({
  to:'test@example.com',subject:'Oferta',body:'Novedades para tu equipo',
  category:'marketing',unsubscribeUrl:'https://garciloga.com/otro'
 }),/INVALID_UNSUBSCRIBE_URL/);
 assert.throws(()=>createHarkatResendPayload({
  to:'test@example.com',subject:'Oferta',body:'Novedades para tu equipo',
  category:'marketing',unsubscribeUrl:'http://garciloga.com/comunicaciones/baja?rid='+rid
 }),/UNSUBSCRIBE_REQUIRED|INVALID_UNSUBSCRIBE_URL/);
});
test('One-click accepts only POST, never mutates on GET, and uses signed server-side token',()=>{
 const route=read('app/api/comunicaciones/baja/one-click/route.ts');
 const helper=read('lib/harkat/communications-opt-out-server.ts');
 const visible=read('app/comunicaciones/baja/page.tsx');
 assert.match(route,/export async function POST/);
 assert.doesNotMatch(route,/export async function GET/);
 assert.match(route,/optOutHarkatMarketingRecipient/);
 assert.match(helper,/verifyHarkatUnsubscribe/);
 assert.match(helper,/marketing_opt_out_at/);
 assert.match(helper,/upsert/);
 assert.match(visible,/method="post"/);
 assert.doesNotMatch(visible,/\.upsert\(/);
});
