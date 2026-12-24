import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {CLOCK_PANEL_COPY,clockAlertText,clockPanelText} from '../lib/horizonte/clock-panel.ts';
const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const files=['app/asistencia/checada.tsx','app/asistencia/jornada-command.tsx','app/asistencia/presence-camera.tsx','app/inicio/free-home-clock.tsx','app/inicio/time-clock-widget.tsx'];
const params=text=>[...text.matchAll(/\{[xy]\}/g)].map(m=>m[0]).sort().join();

test('cada texto del panel del reloj tiene traducción y conserva sus datos',()=>{
 for(const file of files)for(const [,key] of read(file).matchAll(/\bt\("([^"]+)"/g))assert.ok(CLOCK_PANEL_COPY[key],file+': '+key);
 for(const [key,row] of Object.entries(CLOCK_PANEL_COPY)){
  assert.equal(row.length,3,key);
  for(const text of row){assert.ok(text.trim(),key);assert.equal(params(text),params(key),key);}
 }
});
test('los motivos de rechazo, estados y avisos de cámara también se traducen',()=>{
 const checada=read(files[0]),free=read(files[3]),camera=read(files[2]);
 const values=[checada.slice(checada.indexOf('const REJECT:')),checada.match(/const STATE_LABEL[^\n]+/)[0],free.slice(free.indexOf('const labels'),free.indexOf('function elapsedSeconds'))]
  .flatMap(part=>[...part.matchAll(/:\s*["']([^"']+)["']/g)].map(m=>m[1]));
 values.push(...[...camera.matchAll(/(?:return|fail\(|setMessage\(|useState\()\s*"([^"]+)"/g)].map(m=>m[1]));
 assert.ok(values.length>35);
 for(const value of values)assert.ok(CLOCK_PANEL_COPY[value],value);
});
test('las alertas del servidor se traducen conservando minutos, códigos y hora',()=>{
 const source=read('lib/time-tracking/proactive.ts')+read('lib/time-tracking/break-lock.ts');
 const messages=[...source.matchAll(/code: "[A-Z_]+", severity: "[A-Z]+"(?: as const)?, message: (`[^`]+`|"[^"]+")/g)].map(m=>m[1].slice(1,-1).replace(/\$\{toIso\((?:[^{}]*)\)\}/g,'2026-12-24T15:00:00.000Z').replace(/\$\{r\.code\}/g,'MEAL_1').replace(/\$\{[^{}]+\}/g,'12'));
 assert.ok(messages.length>=11);
 for(const message of messages){
  const english=clockAlertText('en',message,'America/Mexico_City');
  assert.notEqual(english,message);
  assert.doesNotMatch(english,/\{[xy]\}|\d{4}-\d\d-\d\dT/);
  for(const value of ['12','MEAL_1'])if(message.includes(value)&&!message.includes('T15:00'))assert.ok(english.includes(value),english);
 }
 assert.match(clockAlertText('en','Podrás registrar tu entrada a partir de 2026-12-24T15:00:00.000Z.','America/Mexico_City'),/9:00/);
 assert.equal(clockAlertText('en','Aviso escrito por la empresa.'),'Aviso escrito por la empresa.');
});
test('en español el texto no cambia y cada idioma reutiliza su función',()=>{
 for(const key of Object.keys(CLOCK_PANEL_COPY))assert.equal(clockPanelText('es')(key),key);
 assert.equal(clockPanelText('en'),clockPanelText('en'));
 assert.equal(clockPanelText('en')('Turno: {x} – {y}',{x:'9:00',y:'18:00'}),'Shift: 9:00 – 18:00');
});
