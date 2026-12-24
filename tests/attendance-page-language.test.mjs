import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {ATTENDANCE_COPY,attendanceText} from '../lib/horizonte/attendance-page.ts';
import {TEAM_ATTENDANCE_COPY,teamAttendanceText} from '../lib/horizonte/team-attendance.ts';
import {CLOCK_PANEL_COPY} from '../lib/horizonte/clock-panel.ts';
const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const files=['page','overtime-request','correction-form','sign-period'].map(name=>'app/asistencia/'+name+'.tsx');
const known=key=>ATTENDANCE_COPY[key]??CLOCK_PANEL_COPY[key];
const params=text=>[...text.matchAll(/\{[xy]\}/g)].map(m=>m[0]).sort().join();
const values=source=>[...source.matchAll(/[A-Z_0-9]+:\s*"([^"]+)"/g)].map(m=>m[1]);

test('cada texto de Mi asistencia tiene traducción y conserva sus datos',()=>{
 for(const file of files){
  const keys=[...read(file).matchAll(/\bt\("([^"]+)"/g)].map(m=>m[1]);
  assert.ok(keys.length>8,file);
  for(const key of keys)assert.ok(known(key),file+': '+key);
 }
 for(const [key,row] of Object.entries(ATTENDANCE_COPY)){
  assert.equal(row.length,3,key);
  for(const text of row){assert.ok(text.trim(),key);assert.equal(params(text),params(key),key);}
  assert.ok(!(key in CLOCK_PANEL_COPY),'repetido en clock-panel: '+key);
 }
});
test('estados, conceptos, avisos, motivos y errores del servidor se traducen',()=>{
 const context=read('lib/time-tracking/page-context.ts');
 const part=name=>context.slice(context.indexOf('export const '+name)).split('};')[0];
 const all=[...['PUNCH_LABEL','SESSION_STATE_LABEL','EXCEPTION_LABEL','BUCKET_LABEL'].flatMap(name=>values(part(name))),
  ...values(read('app/asistencia/api.ts')),...values(read(files[1]).split('type RequestItem')[0]),
  ...[...read(files[2]).matchAll(/\["[A-Z_]+", "([^"]+)"\]/g)].map(m=>m[1])];
 assert.ok(all.length>75);
 for(const value of all)assert.ok(known(value),value);
});
test('la página no deja texto fijo en español fuera de la traducción',()=>{
 for(const file of files)for(const [,text] of read(file).matchAll(/(?<=["}a-z0-9])>\s*([A-ZÁÉÍÓÚ¿¡][^<>{}=;()]*[a-záéíóúñ]{3}[^<>{}=;()]*)</g))assert.fail(file+': '+text.trim());
});
test('en español no cambia y un código desconocido del servidor no se muestra',()=>{
 for(const key of Object.keys(ATTENDANCE_COPY))assert.equal(attendanceText('es')(key),key);
 assert.equal(attendanceText('en')('Mi asistencia'),'My attendance');
 assert.doesNotMatch(read(files[1]),/detail as string/);
});

test('la vista del supervisor traduce sus textos, etiquetas, motivos y errores',()=>{
 const names=['page','overtime-inbox','board','presence-review-inbox','offline-recovery-inbox','attendance-report'];
 const team=key=>TEAM_ATTENDANCE_COPY[key]??known(key);
 for(const name of names){
  const file='app/asistencia/equipo/'+name+'.tsx',source=read(file);
  const keys=[...source.matchAll(/\btr?\("([^"]+)"/g)].map(m=>m[1]);
  assert.ok(keys.length>5,file);
  for(const key of keys)assert.ok(team(key),file+': '+key);
  // Mapas de código a texto que se traducen al mostrarse.
  for(const value of values(source).filter(value=>/[a-záéíóúñ]{3}/.test(value)))assert.ok(team(value),file+': '+value);
  for(const [,text] of source.matchAll(/(?<=["}a-z0-9])>\s*([A-ZÁÉÍÓÚ¿¡][^<>{}=()]*[a-záéíóúñ]{3}[^<>{}=()]*)</g))if(text.trim()!=='Presence Shield')assert.fail(file+': '+text.trim());
 }
 const context=read('lib/time-tracking/page-context.ts');
 for(const map of ['CORRECTION_REASON_LABEL','OPEN_SHIFT_REASON_LABEL'])
  for(const value of values(context.slice(context.indexOf('export const '+map)).split('};')[0]))assert.ok(team(value),value);
 for(const [,value] of read('app/asistencia/equipo/actions.ts').matchAll(/"([A-ZÁÉÍÓÚ][^"]*\.)"/g))assert.ok(team(value),value);
 // Encabezados y estados de la vista previa del reporte.
 const route=read('app/api/v1/timecards/history/export/route.ts'),headers=route.slice(route.indexOf('const headers = [')).split('];')[0];
 for(const [,value] of headers.matchAll(/"([^"]+)"/g))assert.ok(team(value),value);
 for(const value of values(route.slice(route.indexOf('const CARD_STATUS')).split('} as const')[0]))assert.ok(team(value),value);
 for(const [,value] of read('lib/time-tracking/attendance-report-presence.ts').matchAll(/(?:status:|status = |\?\? |: )"([A-Z][^"]*[a-z][^"]*)"/g))assert.ok(team(value),value);
 for(const [key,row] of Object.entries(TEAM_ATTENDANCE_COPY)){
  assert.equal(row.length,3,key);
  for(const text of row){assert.ok(text.trim(),key);assert.equal(params(text),params(key),key);}
  assert.ok(!known(key),'repetido: '+key);
  assert.equal(teamAttendanceText('es')(key),key);
 }
 assert.equal(teamAttendanceText('en')('Asistencia del equipo'),'Team attendance');
 for(const name of ['overtime-inbox','presence-review-inbox'])assert.doesNotMatch(read('app/asistencia/equipo/'+name+'.tsx'),/detail as string|new Error\(j\.error/);
});

test('la nota «Opcional» de los campos compartidos llega a todas las secciones del catálogo',()=>{
 const script=read('scripts/localization-sections.mjs');
 assert.match(script,/readdirSync\('app\/ui'\)[\s\S]*?common\.add\(match\[2\]\)/);
 assert.match(read('app/ui/fields.tsx'),/t\('Opcional'\)/);
});
