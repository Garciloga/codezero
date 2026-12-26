import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const file=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');

test('incremental decisions use existing personal Prisma attempts, chapter releases and server revalidation',()=>{
 const page=file('app/mobile/decisiones/page.tsx');
 assert.match(page,/mobileToolboxPaused\(\)/);
 assert.match(page,/getServerUser\(\)/);
 assert.match(page,/account\.profile\?\.status!=='active'/);
 assert.match(page,/personalDetroidSession\(\)/);
 assert.match(page,/session\.campaign\(\)/);
 assert.match(page,/session\.service\.attempts\(session\.actor,null\)/);
 assert.match(page,/session\.revalidate\(\)/);
 assert.match(page,/\.filter\(x=>x\.available\)\.slice\(0,3\)/);
 assert.match(page,/href=\{'\/detroid\?attempt='\+encodeURIComponent\(a\.id\)\}/);
 assert.match(page,/href=\{'\/detroid\?chapter='\+next\.chapter\}/);
 assert.match(page,/chapters\.filter\(c=>c\.completed\)/);
 assert.doesNotMatch(page,/createAdminSupabase|\.insert\(|\.upsert\(|\.update\(|randomUUID|setInterval|localStorage/);
});

test('personal dashboards reuse reviewed competency analytics and display zero only when returned',()=>{
 const page=file('app/mobile/progreso/page.tsx');
 assert.match(page,/prismaAnalyticsEnabled\(\)/);
 assert.match(page,/readIndividualAnalytics\(null\)/);
 assert.match(page,/data\.stateCounts\.validated/);
 assert.match(page,/data\.stateCounts\.observed/);
 assert.match(page,/data\.stateCounts\.pending_review/);
 assert.match(page,/data\.stateCounts\.no_evidence/);
 assert.match(page,/data\.riskRecovery\.decisions/);
 assert.match(page,/data\?\.monthly\.slice\(-6\)/);
 assert.match(page,/m\.verified/);
 assert.match(page,/No mostraremos cifras aproximadas/);
 assert.match(page,/session\.campaign\(\)/);
 assert.match(page,/session\.revalidate\(\)/);
 assert.match(page,/href="\/analytics\/prisma"/);
 assert.doesNotMatch(page,/createAdminSupabase|\.insert\(|\.upsert\(|\.update\(|rankPeople|automaticScore/);
});

test('Pocket bottom bar stays compact; Prisma and progress remain accessible via modules',()=>{
 const nav=file('app/components/mobile-tabs.tsx');
 const modules=file('app/mobile/pocket-modules.tsx');
 assert.match(nav,/const personal=mobileCenterEnabled\?\[/);
 assert.match(nav,/href:"\/mobile\/jornada"/);
 assert.match(nav,/href:"\/mobile\/modulos"/);
 assert.match(nav,/href:"\/profile"/);
 assert.match(modules,/href:"\/mobile\/decisiones"/);
 assert.match(modules,/href:"\/mobile\/progreso"/);
 assert.match(modules,/href:"\/practicar"/);
 assert.match(nav,/prismaActive\?/);
 assert.match(nav,/href:courseHref/);
 assert.match(nav,/workspace==='platform'/);
 assert.match(nav,/workspace==='company'/);
 assert.match(nav,/workspace==='team'/);
 assert.match(nav,/gx-support-dock-slot/);
 assert.match(nav,/pathname==="\/mobile"/);
 for(const locale of ['Módulos','Modules'])assert.ok(nav.includes(locale),locale);
});

test('Mi día keeps live Clock In and absence request while routing development through modules',()=>{
 const hub=file('app/mobile/mobile-workday.tsx');
 const modules=file('app/mobile/pocket-modules.tsx');
 const moduleCSS=file('app/mobile/mobile-journey.module.css');
 assert.match(hub,/InicioTimeClock/);
 assert.match(hub,/Solicitar días/);
 assert.match(hub,/PocketModules/);
 assert.match(hub,/href="\/mobile\/decisiones"/);
 assert.match(hub,/href="\/mobile\/progreso"/);
 assert.match(hub,/href="\/pasaporte"/);
 assert.match(modules,/name:"Time Off"/);
 assert.ok(modules.includes('{id:"docs",name:"Documentos"'),"Documents module is present");
 assert.ok(modules.includes("href:documentsHref"),"Documents route is tenant-scoped");
 assert.match(modules,/href:"\/practicar"/);
 assert.match(moduleCSS,/@media\(max-width:370px\)/);
 assert.match(moduleCSS,/\.metricGrid/);
 assert.match(moduleCSS,/\.trendList/);
 assert.match(moduleCSS,/:focus-visible/);
 assert.match(moduleCSS,/--(vivo-text|gds-ink)/);
});

test('simulations cannot be misrepresented as validated job performance',()=>{
 const decisions=file('app/mobile/decisiones/page.tsx');
 const progress=file('app/mobile/progreso/page.tsx');
 assert.match(decisions,/consecuencias son simuladas/);
 assert.match(decisions,/No son evaluaciones de empleo/);
 assert.match(progress,/competencias validadas requieren evidencia y revisión humana/);
 assert.match(progress,/no equivalen a desempeño laboral/);
 assert.match(progress,/—/);
 const analytics=file('lib/detroid/prisma-analytics-server.ts');
 assert.match(analytics,/export async function readIndividualAnalytics/);
 assert.match(analytics,/s\.user\.id/);
 assert.match(analytics,/const person = await readTrainingPerson\(s, s\.user\.id, org\)/);
});
