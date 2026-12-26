import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');

test('Pocket renders real workday first, then the existing supplemental device toolkit',()=>{
 const page=read('app/mobile/page.tsx');
 const hub=read('app/mobile/mobile-workday.tsx');
 const modules=read('app/mobile/pocket-modules.tsx');
 assert.ok(page.indexOf('<MobileWorkday')<page.indexOf('<MobileToolkit'),'workday must come first');
 assert.match(hub,/import InicioTimeClock from '\.\.\/inicio\/time-clock-widget'/);
 assert.match(hub,/<InicioTimeClock organizationId=\{organizationId\} userId=\{userId\} showUnavailable strictOrganization\/>/);
 for(const title of ['Clock In','Time Tracking','Time Off','Documentos'])
  assert.ok(modules.includes(title),title);
 assert.match(hub,/Solicitar días/);
 assert.match(hub,/\/time-off\?empresa=/);
 assert.ok(modules.includes('{id:"docs",name:"Documentos"'),"Documents module is present");
 assert.ok(modules.includes("href:documentsHref"),"Documents route is tenant-scoped");
});

test('Pocket preserves the real tenant-scoped clock and guards leave access',()=>{
 const clock=read('app/inicio/time-clock-widget.tsx');
 const hub=read('app/mobile/mobile-workday.tsx');
 assert.match(clock,/p_entitlement:'time_tracking'/);
 assert.match(clock,/\.rpc\('tt_my_context'/);
 assert.match(clock,/return <Checada organizationId=\{organizationId\} employeeId=\{employeeId\} compact/);
 assert.match(clock,/return <FreeHomeClock key=\{free\.id\}/);
 assert.match(clock,/showUnavailable=false/);
 assert.match(clock,/data-jornada-unavailable/);
 assert.match(hub,/organizationId&&canViewTimeTracking/);
 assert.match(hub,/organizationId&&canViewTimeOff/);
 assert.match(hub,/\/asistencia\?empresa=/);
 assert.match(hub,/\/time-off\?empresa=/);
 assert.match(hub,/\{leaveHref&&<section id="pocket-timeoff-title"/);
 const page=read('app/mobile/page.tsx');
 assert.match(page,/if\(!user\) redirect\("\/login"\)/);
 assert.match(page,/accountNavigation\(\)/);
 assert.match(page,/account\.profile\?\.status!=="active"/);
 assert.match(page,/readPocketWorkforceAccess\(organizationId\)/);
 const access=read('lib/pocket/workforce-access.ts');
 assert.match(access,/has_module_access/);
 assert.match(access,/p_entitlement:'time_tracking'/);
 assert.match(access,/tt_my_context/);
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
 assert.match(nav,/\{href:"\/mobile",label:t\.home,icon:"home"/);
 assert.match(nav,/href:"\/mobile\/jornada"/);
 assert.match(nav,/href:"\/mobile\/modulos"/);
 assert.match(nav,/href:"\/profile"/);
 assert.match(read("app/mobile/pocket-modules.tsx"),/href:"\/mobile\/decisiones"/);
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
 assert.match(workforceCss,/--(vivo|gds)-surface/);
 assert.match(workforceCss,/--(vivo|gds)-(text|ink)/);
});

test('Only verified workforce routes become clickable modules',()=>{
 const hub=read('app/mobile/mobile-workday.tsx');
 const modules=read('app/mobile/pocket-modules.tsx');
 assert.match(modules,/href:attendanceHref/);
 assert.match(modules,/href:leaveHref/);
 // Documents is enabled by default for users with a selected organization;
 // its destination still passes through the authenticated tenant-scoped page.
 assert.match(modules,/const documentsHref=organizationId\?/);
 assert.match(modules,/\{id:"docs",name:"Documentos"[^\n]*href:documentsHref/);
 assert.match(modules,/canViewTimeOff/);
 assert.doesNotMatch(hub,/createAdminSupabase|<form|onSubmit=|fetch\(/);
 assert.doesNotMatch(modules,/createAdminSupabase|<form|onSubmit=|fetch\(/);
});

test('Pocket jornada and module discovery remain authenticated, without fake leave writes',()=>{
 const journey=read('app/mobile/jornada/page.tsx');
 const modulesPage=read('app/mobile/modulos/page.tsx');
 const catalogue=read('app/mobile/pocket-modules.tsx');
 for(const source of [journey,modulesPage]){
  assert.match(source,/mobileToolboxPaused\(\)/);
  assert.match(source,/getServerUser\(\)/);
  assert.match(source,/accountNavigation\(\)/);
  assert.match(source,/readPocketWorkforceAccess\(organizationId\)/);
 }
 assert.match(journey,/<InicioTimeClock organizationId=\{organizationId\} userId=\{user\.id\} showUnavailable strictOrganization\/>/);
 assert.match(modulesPage,/<PocketModules organizationId=\{organizationId\} \{\.\.\.workforce\} inventoryAssets=\{inventoryAssets\} inventoryOperations=\{inventoryOperations\} searchable\/>/);
 assert.match(modulesPage,/\.rpc\("inventory_module_access",\{p_org:organizationId,p_scope:"assets"\}\)/);
 assert.match(modulesPage,/return data===true/);
 assert.match(catalogue,/organizationId&&inventoryAssets\?\[\{id:"my-assets",name:"Mis activos"[^\n]*\/inventario\/mis-activos\?empresa=/);
 assert.match(catalogue,/type="search"/);
 assert.match(catalogue,/const available=modules\.filter/);
 assert.match(catalogue,/&origen=pocket/);
 assert.doesNotMatch(catalogue,/onSubmit=|method:"POST"|method:"PATCH"/);
});

test('Pocket leave entry is a presentation change; business rules stay in existing workspace',()=>{
 const page=read('app/asistencia/ausencias/page.tsx');
 const css=read('app/asistencia/ausencias/leave.module.css');
 assert.match(page,/asistenciaContext\(empresa,\s*['"]time_off['"]\)/);
 assert.match(page,/<LeaveWorkspace organizationId=\{ctx\.organizationId\} isManager=\{ctx\.isManager\} canEdit=\{ctx\.canEditTimeOff\}\/>/);
 assert.match(page,/data-pocket-origin=\{fromPocket\?'true':undefined\}/);
 assert.match(css,/\.page\[data-pocket-origin="true"\]/);
 assert.match(css,/--vivo-text/);
 assert.match(css,/@media\(max-width:345px\)/);
});

test('Pocket access fails closed per organization and distinguishes employee from admin',()=>{
 const access=read('lib/pocket/workforce-access.ts');
 assert.match(access,/if\(!organizationId\)return/);
 assert.match(access,/if\(grantError\|\|granted!==true\)/);
 assert.match(access,/if\(contextError\|\|!row\?\.role\)/);
 assert.match(access,/const hasEmployee=/);
 assert.match(access,/const isAdmin=/);
 assert.match(access,/canRequestTimeOff:timeOff\.canView&&timeOff\.canEdit&&hasEmployee/);
 assert.match(access,/canManageTimeOff:isAdmin/);
 assert.match(access,/needsEmployeeRecord:!hasEmployee/);
 assert.doesNotMatch(access,/createAdminSupabase|service_role|insert\(|update\(/);
 const hub=read('app/mobile/mobile-workday.tsx');
 assert.match(hub,/organizationId&&canViewTimeOff/);
 assert.doesNotMatch(hub,/absenceActionUnavailable/);
 const journey=read('app/mobile/jornada/page.tsx');
 assert.match(journey,/data-pocket-page="jornada"/);
 assert.match(read('app/mobile/mobile-workday.module.css'),/\.workday\[data-pocket-page="jornada"\]/);
});

test('Pocket module discovery supports accessible search and category filters',()=>{
 const catalogue=read('app/mobile/pocket-modules.tsx');
 const css=read('app/mobile/mobile-workday.module.css');
 assert.match(catalogue,/type="search"/);
 assert.match(catalogue,/role="group" aria-label=\{tr\("Filtrar módulos por categoría"\)\}/);
 assert.match(catalogue,/aria-pressed=\{category===value\}/);
 assert.match(catalogue,/category==="Todos"\|\|m.category===category/);
 assert.match(css,/\.moduleFilters button\[aria-pressed="true"\]/);
 assert.match(css,/\.moduleFilters button:focus-visible/);
});

test('Pocket Time Off deep-link requires exact selected tenant',()=>{
 const page=read('app/asistencia/ausencias/page.tsx');
 assert.match(page,/fromPocket && \(!empresa \|\| ctx.organizationId!==empresa\)/);
 assert.match(page,/if \(!ctx \|\| !ctx\.canViewTimeOff\) notFound\(\)/);
});

test('Clock in Pocket cannot fall back to a different Free company',()=>{
 const clock=read('app/inicio/time-clock-widget.tsx');
 const hub=read('app/mobile/mobile-workday.tsx');
 const jornada=read('app/mobile/jornada/page.tsx');
 assert.match(clock,/strictOrganization=false/);
 assert.match(clock,/if\(strictOrganization&&!selected&&\(organizationId\|\|orgs\.length!==1\)\)return unavailable/);
 assert.match(clock,/const selected=orgs\.find\(o=>o\.id===organizationId\)/);
 assert.match(clock,/const free=selected\?\?orgs\[0\]/);
 assert.match(hub,/showUnavailable strictOrganization/);
 assert.match(jornada,/showUnavailable strictOrganization/);
 assert.doesNotMatch(clock,/const free=orgs\.find\(o=>o\.id===organizationId\)\?\?orgs\[0\]/);
});

test('Vacation status card only reads current authenticated tenant API',()=>{
 const card=read('app/mobile/pocket-leave-preview.tsx');
 const home=read('app/mobile/mobile-workday.tsx');
 const css=read('app/mobile/mobile-workday.module.css');
 assert.match(home,/canViewTimeOff&&organizationId&&<PocketLeavePreview key=\{organizationId\} organizationId=\{organizationId\}\/>/);
 assert.match(card,/credentials:"same-origin"/);
 assert.match(card,/cache:"no-store"/);
 assert.match(card,/controller\.abort\(\)/);
 for(const endpoint of ['policies','balance','requests']) assert.ok(card.includes('"'+endpoint+'"'),endpoint);
 assert.match(card,/category==="VACATION_STATUTORY"/);
 assert.match(card,/status==="PENDING_APPROVAL"/);
 assert.match(card,/state==="unavailable"/);
 assert.match(css,/\.leavePreviewGrid/);
 assert.doesNotMatch(card,/method:"POST"|\.insert\(|createAdminSupabase|localStorage/);
});

test('Pocket links Time Off without changing the global commercial release catalog',()=>{
 const catalog=read('lib/feature-catalog.ts');
 const modules=read('app/mobile/pocket-modules.tsx');
 assert.match(catalog,/feature\('workforce\.timeoff\.manage'[^\n]*null,'organization','unassigned',null,\[\],'planned'/);
 assert.match(catalog,/feature\('workforce\.documents\.manage'[^\n]*null,'organization','unassigned',null,\[\],'planned'/);
 assert.match(modules,/\/time-off\?empresa=/);
 assert.match(catalog,/A route in source code is not proof of a live operation/);
});

test('Pocket leave entry opens the form, never a hidden alternative tenant',()=>{
 const home=read('app/mobile/mobile-workday.tsx');
 const jornada=read('app/mobile/jornada/page.tsx');
 const page=read('app/asistencia/ausencias/page.tsx');
 const workspace=read('app/asistencia/ausencias/workspace.tsx');
 const css=read('app/asistencia/ausencias/leave.module.css');
 assert.match(home,/&origen=pocket.*canRequestTimeOff\?\x27#leave-new-title\x27/);
 assert.match(jornada,/&origen=pocket.*canRequestTimeOff\?"#leave-new-title"/);
 assert.match(page,/fromPocket&&ctx.employeeId&&<nav className=\{s.pocketLeaveNav\}/);
 for(const anchor of ['leave-balance-title','leave-new-title','leave-requests-title']){
  assert.ok(page.includes('href="#'+anchor+'"'),anchor);
  assert.ok(workspace.includes('id="'+anchor+'"'),anchor);
 }
 assert.match(css,/\.pocketLeaveNav/);
 assert.match(css,/scroll-margin-top:100px/);
});

test('Pocket preview does not aggregate balances across distinct vacation policies',()=>{
 const card=read('app/mobile/pocket-leave-preview.tsx');
 assert.match(card,/vacationPolicies.length===1/);
 assert.match(card,/vacationPolicies:vacationPolicies.length/);
 assert.match(card,/Hay varias políticas: consúltalas por separado/);
 assert.match(card,/Sin política asignada/);
 assert.doesNotMatch(card,/vacationPolicies\.reduce\(/);
});

test('mobile authenticated canvas never uses the fixed-height emerald body band',()=>{
 const css=read('app/design-system/emerald-premium-2.css');
 assert.match(css,/body:has\(\.vivo-shell,\.pocket-employee-shell\)\s*\{\s*background: var\(--ep2-canvas\) !important/);
 assert.match(css,/\.inicio-hr-welcome\s*\{\s*background: var\(--ep2-grad-hero\)/);
});
test('unavailable mobile destinations are omitted rather than rendered as inert controls',()=>{
 const hub=read('app/mobile/mobile-workday.tsx');
 const jornada=read('app/mobile/jornada/page.tsx');
 const catalogue=read('app/mobile/pocket-modules.tsx');
 assert.match(hub,/\{leaveHref&&<a href="#pocket-timeoff-title"/);
 assert.match(jornada,/\{leaveHref&&<section className=\{s.absenceSection\}/);
 for(const source of [hub,jornada]) assert.doesNotMatch(source,/absenceActionUnavailable/);
 assert.match(catalogue,/m.href&&!isWebOnlyMobileDestination\(m.href\)/);
 assert.doesNotMatch(catalogue,/moduleDisabled/);
 for(const path of ['app/asistencia/page.tsx','app/asistencia/equipo/page.tsx','app/asistencia/historial/page.tsx'])
   assert.match(read(path),/\{ctx.canViewTimeOff&&<(?:p><)?Link/);
 assert.match(read('app/asistencia/ausencias/page.tsx'),/\{ctx.employeeId&&<Link href=\{"\/time-off\/ciclos"/);
});
