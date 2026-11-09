import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {
 HARKAT_FROM,HARKAT_REPLY_TO,HARKAT_ATTACHMENT_BUCKET,
 validHarkatFileMetadata,matchingFileSignature,renderHarkatEmail,createHarkatResendPayload
} from '../lib/harkat/communications-email.mjs';

const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const png=new Uint8Array([0x89,0x50,0x4e,0x47,0x0d,0x0a,0x1a,0x0a,0x00]);
test('Sender and Reply-To use the corporate domain, never Gmail or a fake address',()=>{
 assert.equal(HARKAT_FROM,'Isaac García <isaac.garciloga@garciloga.com>');
 assert.equal(HARKAT_REPLY_TO,'isaac.garciloga@garciloga.com');
 const payload=createHarkatResendPayload({
  to:'cliente@example.com',subject:'Una noticia',body:'Hola, cómo estás?',category:'service_notice'
 });
 assert.equal(payload.from,HARKAT_FROM);
 assert.deepEqual(payload.reply_to,[HARKAT_REPLY_TO]);
 assert.deepEqual(payload.to,['cliente@example.com']);
 assert.ok(payload.html.includes('Hola, cómo estás?'));
});
test('HTML is escaped; regular email does not force a marketing template or tracking pixels',()=>{
 const r=renderHarkatEmail({body:'Hola <script>alert(1)</script>\n**Gracias** y _hasta pronto_\n[Leer](https://garciloga.com)',category:'service_notice'});
 assert.ok(r.html.includes('&lt;script&gt;'));
 assert.ok(!r.html.includes('<script>'));
 assert.ok(r.html.includes('<strong>Gracias</strong>'));
 assert.ok(r.html.includes('<em>hasta pronto</em>'));
 assert.ok(!r.html.includes('tracking'));
 assert.ok(!r.html.includes('Cancelar suscripción'));
 assert.ok(r.html.includes('https://garciloga.com'));
});
test('Commercial messages require unsubscribe URL even if they look like normal personal emails',()=>{
 assert.throws(()=>renderHarkatEmail({body:'Hola',category:'marketing'}),/UNSUBSCRIBE_REQUIRED/);
 const x=renderHarkatEmail({body:'Hola',category:'marketing',unsubscribeUrl:'https://garciloga.com/preferencias'});
 assert.ok(x.html.includes('Cancelar suscripción'));
 assert.ok(x.text.includes('Cancelar suscripción'));
});
test('CID image is embedded and must match an actual owned draft attachment',()=>{
 const image={filename:'demo.png',mime_type:'image/png',is_inline:true,content_id:'img-abc123',base64:'iVBORw0K'};
 const payload=createHarkatResendPayload({
  to:'cliente@example.com',subject:'Una demo',body:'Hola\n[[imagen:img-abc123]]\nHasta luego',
  category:'critical_incident',attachments:[image]
 });
 assert.ok(payload.html.includes('src="cid:img-abc123"'));
 assert.equal(payload.attachments[0].content_id,'img-abc123');
 assert.equal(payload.attachments[0].content_type,'image/png');
 assert.throws(()=>renderHarkatEmail({body:'[[imagen:img-false]]',category:'critical_incident'}),/NOT_ATTACHED/);
});
test('Uploads reject spoofed image extensions, executable types and oversized files',()=>{
 assert.equal(validHarkatFileMetadata({name:'contrato.pdf',type:'application/pdf',size:2000}),true);
 assert.equal(validHarkatFileMetadata({name:'malware.exe',type:'application/octet-stream',size:5}),false);
 assert.equal(validHarkatFileMetadata({name:'foto.svg',type:'image/svg+xml',size:100},'inline'),false);
 assert.equal(validHarkatFileMetadata({name:'contrato.pdf',type:'application/pdf',size:4*1024*1024}),false);
 assert.equal(validHarkatFileMetadata({name:'reporte.pdf',type:'application/pdf',size:2000},'inline'),false);
 assert.equal(matchingFileSignature('image/png',png),true);
 assert.equal(matchingFileSignature('application/pdf',png),false);
});
test('Uploads and editing are strictly owner-scoped; content is stored privately',()=>{
 const fileApi=read('app/api/admin/crm/comunicaciones/adjuntos/route.ts');
 const draftsApi=read('app/api/admin/crm/comunicaciones/route.ts');
 const sql=read('supabase/migrations/20261110193000_harkat_communications_attachments.sql');
 const page=read('app/admin/crm/comunicaciones/[id]/page.tsx');
 assert.match(fileApi,/staff\.profile\.role!=='owner'/);
 assert.match(fileApi,/isTrustedBrowserRequest/);
 assert.match(fileApi,/matchingFileSignature/);
 assert.match(fileApi,/\.eq\('created_by',staff\.user\.id\)/);
 assert.match(draftsApi,/action==='update'/);
 assert.match(page,/HARKAT_FROM/);
 assert.match(page,/encType="multipart\/form-data"/);
 assert.match(sql,/storage\.buckets/);
 assert.match(sql,/false,\s*3145728/);
 assert.match(sql,/alter table public\.harkat_communication_attachments enable row level security/);
 assert.equal(HARKAT_ATTACHMENT_BUCKET,'harkat-communication-attachments');
 assert.doesNotMatch(fileApi,/https:\/\/api\.resend\.com\/emails|send_email\(/);
});


test('Plain-text alternative reads like a normal email without editor-only markup',()=>{
 const rendered=renderHarkatEmail({
  body:'**Hola**, _equipo_\\n[Conoce Garciloga](https://garciloga.com)\\n[[imagen:img-abc123]]',
  category:'service_notice',
  attachments:[{filename:'foto.png',mime_type:'image/png',is_inline:true,content_id:'img-abc123'}]
 });
 assert.ok(rendered.text.includes('Hola, equipo'));
 assert.ok(rendered.text.includes('Conoce Garciloga: https://garciloga.com'));
 assert.ok(rendered.text.includes('[Imagen adjunta: foto.png]'));
 assert.ok(!rendered.text.includes('[[imagen:'));
 assert.ok(!rendered.text.includes('**Hola**'));
 assert.ok(rendered.text.includes('\\n'));
});
