import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const read=(file)=>readFileSync(new URL('../'+file,import.meta.url),'utf8');
const layout=read('app/layout.tsx');
const responsive=read('app/visual-2-1-fluid-quality-20261104.css');
const attendance=read('app/asistencia/asistencia.module.css');
const attendancePage=read('app/asistencia/configuracion/page.tsx');
const attendanceForm=read('app/asistencia/configuracion/forms.tsx');
const version2=read('app/premium-enterprise-20261104.css');

test('Visual 2.1 loads after Visual 2.0 and uses existing brand tokens',()=>{
 const previous="import './premium-enterprise-20261104.css';";
 const latest="import './visual-2-1-fluid-quality-20261104.css';";
 assert.ok(layout.includes(previous));
 assert.ok(layout.includes(latest));
 assert.ok(layout.indexOf(latest)>layout.indexOf(previous));
 for(const key of ['--user-accent','--user-text','--user-surface','--user-muted'])
  assert.ok(responsive.includes(key),'missing '+key);
 assert.match(responsive,/html\[data-design="vivo"\] \.vivo-content/);
 assert.ok(version2.includes('.vivo-content'));
});

test('Known desktop width restrictions are removed from real page roots',()=>{
 assert.match(attendance,/max-width:1120px/); // historical cap still documented
 const upgrade=attendance.slice(attendance.indexOf('Garciloga Visual 2.1'));
 assert.match(upgrade,/\.page\s*\{\s*width:\s*100%;\s*max-width:\s*none/);
 assert.match(upgrade,/margin-inline:\s*0/);
 assert.match(responsive,/main\.wrap\.inicio-page \.inicio\s*\{[\s\S]*?max-width:\s*none/);
 assert.match(responsive,/main\.wrap\.settings-hub\s*\{[\s\S]*?max-width:\s*none/);
 assert.match(responsive,/\.crm-x\.crm-owner-ui\s*\{[\s\S]*?max-width:\s*none/);
 assert.match(responsive,/@media screen and \(min-width:\s*1050px\)/);
 assert.match(responsive,/@media screen and \(min-width:\s*1700px\)/);
});

test('Attendance forms have proper field hierarchy and independent action bar',()=>{
 const upgrade=attendance.slice(attendance.indexOf('Garciloga Visual 2.1'));
 assert.match(upgrade,/\.page > \.grid2\s*\{/);
 assert.match(upgrade,/\.page \.panel \.form :is\(input\.input, select\.input, textarea\.input\)/);
 assert.match(upgrade,/\.page \.panel \.form > \.row:last-child\s*\{/);
 assert.match(upgrade,/grid-column:\s*1\s*\/\s*-1/);
 assert.match(upgrade,/border-top:\s*1px/);
 assert.match(attendancePage,/id="empleados"/);
 assert.match(attendancePage,/id="festivos"/);
 assert.match(attendanceForm,/action=\{run\}/);
 assert.match(attendanceForm,/disabled=\\{pending\\}/);
 assert.match(attendance,/\\.page :global\\(#empleados\\) > \\.form > \\.grid2/);
 assert.match(attendance,/\\.page :global\\(#politicas\\) > \\.form > \\.grid2/);
 assert.match(attendance,/\\.page :global\\(#turnos\\) > \\.form > \\.grid2/);
 assert.match(attendance,/grid-template-columns:\\s*repeat\\(3,\\s*minmax\\(0,1fr\\)\\)/);
});

test('Android and phone layouts protect touch targets and internal table scrolling',()=>{
 assert.match(responsive,/@media screen and \(max-width:\s*900px\)/);
 assert.match(responsive,/@media screen and \(max-width:\s*540px\)/);
 assert.match(attendance,/@media \(max-width:\s*900px\)/);
 assert.match(attendance,/@media \(max-width:\s*520px\)/);
 assert.match(attendance,/env\(safe-area-inset-bottom/);
 assert.match(responsive,/overflow-x:\s*auto/);
 assert.match(attendance,/overscroll-behavior-inline:\s*contain/);
 assert.match(responsive,/min-height:\s*48px/);
 assert.match(attendance,/font-size:\s*16px/);
});

test('Visual pass does not alter app behavior or hide overflow of the whole page',()=>{
 assert.equal((responsive.match(/{/g)||[]).length,(responsive.match(/}/g)||[]).length);
 assert.equal((attendance.match(/{/g)||[]).length,(attendance.match(/}/g)||[]).length);
 for(const file of [responsive,attendance.slice(attendance.indexOf('Garciloga Visual 2.1'))]){
  assert.doesNotMatch(file,/!important|@import|url\(|zoom\s*:|transform:\s*scale\(/);
  assert.doesNotMatch(file,/overflow-x:\s*(hidden|clip)|display:\s*none|pointer-events:\s*none/);
 }
 assert.match(responsive,/@media \(prefers-reduced-motion:\s*reduce\)/);
 assert.match(responsive,/@media \(forced-colors:\s*active\)/);
 assert.match(attendance,/\.page \.panel \.form :is\(input\.input,\s*select\.input,\s*textarea\.input\):focus-visible/);
 assert.doesNotMatch(responsive,/\.public-site|\.brand-logo|\.brand-mark|\.public-login/);
});
