import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');

test('daily mobile workday begins with real Clock In and first-class Time Off and Documents',()=>{
 const page=read('app/mobile/page.tsx');
 const hub=read('app/mobile/mobile-workday.tsx');
 assert.ok(page.indexOf('<MobileWorkday')<page.indexOf('<MobileToolkit'),'workday must come first');
 assert.match(hub,/import InicioTimeClock from '\.\.\/inicio\/time-clock-widget'/);
 assert.match(hub,/<InicioTimeClock organizationId=\{organizationId\} userId=\{userId\}\/>/);
 for(const title of ['Clock In','Time Tracking','Time Off','Mis documentos laborales'])
  assert.ok(hub.includes(title),title);
 assert.match(hub,/En desarrollo/);
 assert.match(hub,/No admite solicitudes todavía/);
 assert.match(hub,/No se ha habilitado el expediente de empleados/);
 assert.doesNotMatch(hub,/href=["']\/(?:time-off|documents|documentos)(?:\/|["'])/);
});

test('workday reuses existing authenticated and tenant-scoped clock operations',()=>{
 const clock=read('app/inicio/time-clock-widget.tsx');
 const workday=read('app/mobile/mobile-workday.tsx');
 assert.match(clock,/p_entitlement:'time_tracking'/);
 assert.match(clock,/\.rpc\('tt_my_context'/);
 assert.match(clock,/return <Checada organizationId=\{organizationId\} compact/);
 assert.match(clock,/return <FreeHomeClock key=\{free\.id\}/);
 assert.match(workday,/organizationId&&paidTimeTracking\?/);
 assert.match(workday,/\/asistencia\?empresa=/);
 const page=read('app/mobile/page.tsx');
 assert.match(page,/if\(!user\) redirect\("\/login"\)/);
 assert.match(page,/accountNavigation\(\)/);
 assert.match(page,/account\.profile\?\.status!=="active"/);
 assert.match(page,/has_module_access/);
 assert.match(page,/p_entitlement:"time_tracking"/);
 assert.doesNotMatch(page,/createAdminSupabase|\.insert\(|\.upsert\(|\.update\(/);
});

test('mobile navigation includes Mi día with server-side pause option and retains courses',()=>{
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
 assert.match(nav,/href:"\/mobile\/progreso"/);
 for(const s of ["day:'Mi día'","day:'My day'","day:'Meu dia'","day:'Ma journée'"])
  assert.ok(nav.includes(s),s);
 assert.match(nav,/href:courseHref/);
 assert.match(nav,/workspace==='platform'/);
 assert.match(nav,/workspace==='company'/);
 assert.match(nav,/workspace==='team'/);
});

test('Pocket tools are supplemental instead of hiding the employee essentials',()=>{
 const page=read('app/mobile/page.tsx');
 const css=read('app/mobile/mobile.css');
 assert.match(page,/<details className="mobile-pocket-auxiliary">/);
 assert.match(page,/Pulso · Acciones rápidas/);
 assert.match(page,/<MobileToolkit accountId=\{user\.id\}/);
 assert.match(css,/\.mobile-pocket-auxiliary>summary:focus-visible/);
 assert.match(css,/--vivo-surface/);
 assert.match(css,/--vivo-text/);
 const workforceCss=read('app/mobile/mobile-workday.module.css');
 assert.match(workforceCss,/@media\(max-width:470px\)/);
 assert.match(workforceCss,/\.shortcutGroup a:focus-visible/);
 assert.match(workforceCss,/\.essentials/);
});

test('future modules must be enabled with real routes and entitlements, not a card',()=>{
 const catalog=read('lib/feature-catalog.ts');
 assert.match(catalog,/feature\('workforce\.timeoff\.manage'[^\n]*null,'organization','unassigned',null,\[\],'planned'\)/);
 assert.match(catalog,/feature\('workforce\.documents\.manage'[^\n]*null,'organization','unassigned',null,\[\],'planned'\)/);
 const hub=read('app/mobile/mobile-workday.tsx');
 assert.doesNotMatch(hub,/form action=|<form|onSubmit=|createAdminSupabase|fetch\(/);
});
