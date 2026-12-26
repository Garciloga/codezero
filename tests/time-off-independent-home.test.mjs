import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {organizeSuiteNavigation,suiteForHref,SUITE_GROUP_ICONS} from '../lib/suite-navigation.ts';

const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const org='11111111-1111-4111-8111-111111111111';

test('Inicio exposes a separate Time Off shortcut without changing Clock In',()=>{
 const home=read('app/inicio/page.tsx');
 const entry=read('app/inicio/time-off-entry.tsx');
 const widget=read('app/inicio/time-clock-widget.tsx');
 const css=read('app/inicio/inicio.css');
 assert.match(home,/<InicioTimeClock organizationId=\{orgId\} userId=\{user\.id\}\/>/);
 assert.match(home,/<InicioTimeOff organizationId=\{orgId\}\/>/);
 assert.ok(home.indexOf('<InicioTimeClock')<home.indexOf('<InicioTimeOff'));
 assert.match(entry,/readPocketWorkforceAccess\(organizationId\)/);
 assert.match(entry,/if\(!canViewTimeOff\)return null/);
 assert.match(entry,/const href='\/time-off'\+query/);
 assert.match(entry,/#leave-new-title/);
 assert.match(entry,/Solicitar días/);
 assert.match(css,/\.inicio-timeoff-entry/);
 assert.match(widget,/<Checada organizationId=\{organizationId\} employeeId=\{employeeId\} compact/);
});

test('Pocket keeps the same surface and offers Time Off before the attendance clock',()=>{
 const mobile=read('app/mobile/mobile-workday.tsx');
 const listing=read('app/mobile/pocket-modules.tsx');
 const summary=read('app/mobile/pocket-leave-preview.tsx');
 const jornada=read('app/mobile/jornada/page.tsx');
 assert.ok(mobile.indexOf('id="pocket-timeoff-title"')<mobile.indexOf('className={s.attendance}'));
 for(const page of [mobile,listing,summary,jornada]){
  assert.match(page,/\/time-off\?empresa=/);
  assert.doesNotMatch(page,/\/asistencia\/ausencias\?empresa=/);
 }
 assert.match(mobile,/&origen=pocket.*canRequestTimeOff\?'#leave-new-title'/);
 assert.match(read('app/mobile/mobile-workday.module.css'),/\.absenceAction/);
});

test('Time Off is its own visible navigation group with unchanged workforce entitlement',()=>{
 const attendance='/asistencia?empresa='+org;
 const leave='/time-off?empresa='+org;
 const groups=organizeSuiteNavigation([{title:'Workforce',items:[
  ['Clock In',attendance,'clock'],['Time Off',leave,'approval']
 ]}]);
 assert.ok(groups.some(g=>g.title==='CLOCK IN · TIME TRACKING'&&g.items.some(i=>i[1]===attendance)));
 assert.ok(groups.some(g=>g.title==='TIME OFF'&&g.items.some(i=>i[1]===leave)));
 assert.equal(suiteForHref(leave),'workforce');
 assert.equal(SUITE_GROUP_ICONS['TIME OFF'],'approval');
});

test('legacy leave route remains accessible and canonical route still uses server tenant guards',()=>{
 const canonical=read('app/time-off/page.tsx');
 const legacy=read('app/asistencia/ausencias/page.tsx');
 assert.match(canonical,/export \{default\} from/);
 assert.match(legacy,/asistenciaContext\(empresa,'time_off'\)/);
 assert.match(legacy,/ctx\.organizationId!==empresa/);
 assert.match(legacy,/LeaveWorkspace/);
});
