import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');

test('Pocket renders real workday first, then the existing supplemental device toolkit',()=>{
 const page=read('app/mobile/page.tsx');
 const hub=read('app/mobile/mobile-workday.tsx');
 assert.ok(page.indexOf('<MobileWorkday')<page.indexOf('<MobileToolkit'),'workday must come first');
 assert.match(hub,/import InicioTimeClock from '\.\.\/inicio\/time-clock-widget'/);
 assert.match(hub,/<InicioTimeClock organizationId=\{organizationId\} userId=\{userId\}\/>/);
 for(const title of ['Clock In','Time Tracking','Time Off','Documentos'])
  assert.ok(hub.includes(title),title);
 assert.match(hub,/Solicitar ausencia/);
 assert.match(hub,/\/asistencia\/ausencias\?empresa=/);
 assert.match(hub,/Pendiente de habilitación/);
});

test('Pocket preserves the real tenant-scoped clock and guards leave access',()=>{
 const clock=read('app/inicio/time-clock-widget.tsx');
 const hub=read('app/mobile/mobile-workday.tsx');
 assert.match(clock,/p_entitlement:'time_tracking'/);
 assert.match(clock,/\.rpc\('tt_my_context'/);
 assert.match(clock,/return <Checada organizationId=\{organizationId\} compact/);
 assert.match(clock,/return <FreeHomeClock key=\{free\.id\}/);
 assert.match(hub,/organizationId&&paidTimeTracking/);
 assert.match(hub,/\/asistencia\?empresa=/);
 assert.match(hub,/\/asistencia\/ausencias\?empresa=/);
 assert.match(hub,/aria-disabled="true"/);
 const page=read('app/mobile/page.tsx');
 assert.match(page,/if\(!user\) redirect\("\/login"\)/);
 assert.match(page,/accountNavigation\(\)/);
 assert.match(page,/account\.profile\?\.status!=="active"/);
 assert.match(page,/has_module_access/);
 assert.match(page,/p_entitlement:"time_tracking"/);
 assert.doesNotMatch(page,/createAdminSupabase|\.insert\(|\.upsert\(|\.update\(/);
});

test('Mobile navigation still uses the existing company-selected Pocket gate',()=>{
 const nav=read('app/components/mobile-tabs.tsx');
 const shell=read('app/components/vivo-shell.tsx');
 const root=read('app/layout.tsx');
 assert.match(root,/mobileCenterEnabled=\{pocketEnabled\}/);
 assert.match(root,/readCompanyMobileExperience\(supabase,selectedPerfOrg\)/);
 assert.match(root,/!mobileToolboxPaused\(\)&&mobileExperience==='pocket'/);
 assert.match(shell,/mobileCenterEnabled=\{mobileCenterEnabled\}/);
 assert.match(nav,/const personal=mobileCenterEnabled\?\[/);
 assert.match(nav,/\{href:"\/mobile",label:t\.day,icon:"clock"/);
 assert.match(nav,/href:"\/mobile\/decisiones"/);
 assert.match(nav,/href:courseHref/);
 assert.match(nav,/workspace==='platform'/);
 assert.match(nav,/workspace==='company'/);
 assert.match(nav,/workspace==='team'/);
});

test('Employee essentials stay visible; toolkit remains an optional disclosure',()=>{
 const page=read('app/mobile/page.tsx');
 const css=read('app/mobile/mobile.css');
 const workforceCss=read('app/mobile/mobile-workday.module.css');
 assert.match(page,/<details className="mobile-pocket-auxiliary">/);
 assert.match(page,/Pulso · Acciones rápidas/);
 assert.match(page,/<MobileToolkit accountId=\{user\.id\}/);
 assert.match(css,/\.mobile-pocket-auxiliary>summary:focus-visible/);
 assert.match(workforceCss,/@media\(max-width:370px\)/);
 assert.match(workforceCss,/\.absenceAction:focus-visible/);
 assert.match(workforceCss,/\.moduleGrid/);
 assert.match(workforceCss,/--vivo-surface/);
 assert.match(workforceCss,/--vivo-text/);
});

test('Only verified workforce routes become clickable modules',()=>{
 const hub=read('app/mobile/mobile-workday.tsx');
 assert.match(hub,/href:attendanceHref/);
 assert.match(hub,/href:leaveHref/);
 assert.match(hub,/href:null,hint:'Pendiente de habilitación'/);
 assert.doesNotMatch(hub,/createAdminSupabase|<form|onSubmit=|fetch\(/);
});
