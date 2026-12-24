import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {loadTs} from './helpers/load-typescript.mjs';
const {systemNoticeTitle,noticeCardText}=loadTs('lib/horizonte/notice-titles.ts');
const read=file=>readFileSync(file,'utf8');

test('data inside a notice title survives translation, in every language',()=>{
 assert.equal(systemNoticeTitle('Tienes 3 evaluación(es) pendiente(s) en «Ciclo $1 (T4)» (cierra el 2026-12-31)','en'),'You have 3 pending review(s) in “Ciclo $1 (T4)” (closes 2026-12-31)');
 assert.equal(systemNoticeTitle('Vencido · Firma pendiente: Acta: anexo','en'),'Overdue · Signature pending: Acta: anexo');
 for(const locale of ['en','pt','fr'])assert.match(systemNoticeTitle('Te asignaron el curso «Liderazgo»',locale),/Liderazgo/);
});
test('Spanish and unknown titles stay exactly as written',()=>{
 assert.equal(systemNoticeTitle('Nueva asignación','es'),'Nueva asignación');
 assert.equal(systemNoticeTitle('Un título desconocido','en'),'Un título desconocido');
 assert.equal(systemNoticeTitle('constructor','en'),'constructor');
});
// Si falla: se agregó un aviso nuevo. Añade su título a lib/horizonte/notice-titles.ts.
test('every title the system writes has a translation',()=>{
 const found=new Set();
 const literal=/'([A-ZÁÉÍÓÚ](?:[^'\n]){7,})'/g;
 for(const file of readdirSync('supabase/migrations').filter(f=>f.endsWith('.sql'))){
  const sql=read('supabase/migrations/'+file);
  for(const call of sql.matchAll(/(?:perform|if)\s+(?:public\.notify_in_app|codezero_private\.(?:tt_ot_notify|leave_[a-z_]*notif[a-z_]*))\([\s\S]*?;/g))
   for(const [,text] of call[0].matchAll(literal))if(/[a-z]/.test(text)&&!text.startsWith('Recordatorio'))found.add(text);
 }
 for(const [,text] of read('lib/notifications-server.ts').matchAll(literal))if(/ /.test(text)&&/^[^<>=]*$/.test(text))found.add(text);
 for(const file of ['lib/growth-suite/session-reminders.ts','lib/growth-suite/campaign-dispatch.ts'])
  for(const [,text] of read(file).matchAll(/p_title:'([^']+)'/g))found.add(text);
 assert.ok(found.size>=35,'solo se encontraron '+found.size);
 const missing=[...found].filter(text=>{
  const sample=/: $/.test(text)?text+'Dato':/«$/.test(text)?null:text;
  return sample&&systemNoticeTitle(sample,'en')===sample;
 });
 assert.deepEqual(missing,[]);
});
test('document reminders are translated whatever their stage',()=>{
 const source=read('lib/employee-documents/signature-reminders.ts');
 for(const [,prefix] of source.matchAll(/"((?:Te pidieron|Documento|Recibo|No se firmó|Firma|Acuse)[^"]*)"/g))
  for(const stage of /pendiente$/.test(prefix)?['','Vencido · ','Vence hoy · ','Vence pronto · ']:[''])
   assert.notEqual(systemNoticeTitle(stage+prefix+': Dato','en'),stage+prefix+': Dato');
});
test('every notice category has a translated label',()=>{
 const {NOTICE_TYPES}=loadTs('lib/notification-types.ts');
 for(const text of [...Object.values(NOTICE_TYPES),'Leído','Sin leer','Marcar leído']){
  assert.notEqual(noticeCardText(text,'en'),text);assert.equal(noticeCardText(text,'es'),text);
 }
});
