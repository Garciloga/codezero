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

test('mobile bottom bar stays compact, role aware and gives Prisma decisions a real entitlement fallback',()=>{
 const nav=file('app/components/mobile-tabs.tsx');
 assert.match(nav,/const personal=mobileCenterEnabled\?\[/);
 assert.match(nav,/href:"\/mobile\/decisiones"/);
 assert.match(nav,/href:"\/mobile\/progreso"/);
 assert.match(nav,/prismaActive\s*\?/);
 assert.match(nav,/href:courseHref/);
 assert.match(nav,/workspace==='platform'/);
 assert.match(nav,/workspace==='company'/);
 assert.match(nav,/workspace==='team'/);
 assert.match(nav,/gx-support-dock-slot/);
 assert.match(nav,/pathname==="\/mobile"/);
 for(const locale of ['Decisiones','Decisions','Decisões','Décisions'])assert.ok(nav.includes(locale),locale);
});

test('Mi día keeps employee essentials while exposing real decision and dashboard routes',()=>{
 const hub=file('app/mobile/mobile-workday.tsx');
 const moduleCSS=file('app/mobile/mobile-journey.module.css');
 assert.match(hub,/InicioTimeClock/);
 assert.match(hub,/Time Off/);
 assert.match(hub,/Mis documentos laborales/);
 assert.match(hub,/href="\/mobile\/decisiones"/);
 assert.match(hub,/href="\/mobile\/progreso"/);
 assert.match(hub,/href="\/pasaporte"/);
 assert.match(hub,/href="\/practicar"/);
 assert.match(moduleCSS,/@media\(max-width:370px\)/);
 assert.match(moduleCSS,/\.metricGrid/);
 assert.match(moduleCSS,/\.trendList/);
 assert.match(moduleCSS,/:focus-visible/);
 assert.match(moduleCSS,/--vivo-text/);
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
