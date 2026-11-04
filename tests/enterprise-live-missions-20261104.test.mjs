import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const source=(path)=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const route=source('app/teams/[organizationId]/suite-360/page.tsx');
const suite=source('app/components/enterprise/enterprise-suite-360.tsx');
const mission=source('app/components/enterprise/enterprise-live-missions.tsx');
const css=source('app/components/enterprise/enterprise-live-missions.module.css');
const team=source('app/teams/[organizationId]/page.tsx');

test('real missions are a first-class tenant-authorized section, never a demo route',()=>{
 assert.match(route,/requireOrganization\(org,LEADERS\)/);
 assert.match(route,/loadOrganizationCommand\(session,'all'\)/);
 assert.match(route,/authorizedViews[\s\S]{0,110}'misiones'/);
 assert.match(route,/workspaceEnabled\(\)/);
 assert.doesNotMatch(route,/createAdminSupabase|service_role|client-demo|DEMO_PEOPLE/);
 assert.match(suite,/EnterpriseLiveMissions/);
 assert.match(suite,/\{id:'misiones',name:'Misiones reales'/);
 assert.match(team,/vista=misiones/);
});
test('mission starts from the already scoped, individually authorized client records',()=>{
 assert.match(suite,/const openable=visible.filter\(p=>Boolean\(p.href\)\)/);
 assert.match(suite,/people=\{openable\} selected=\{selected\}/);
 assert.match(mission,/type Props=\{/);
 assert.match(mission,/selected:CommandPerson\|null/);
 assert.match(mission,/people:CommandPerson\[\]/);
 assert.match(mission,/if?^[\s\S]*/m);
 assert.match(mission,/selected\?\.parentId\?people.find\(p=>p.id===selected.parentId&&p.href\)/);
 assert.match(mission,/href=\{selected.href!\}/);
 assert.doesNotMatch(mission,/createAdminSupabase|service_role|supabase\./);
});
test('five stages use original live operational APIs and human review, not fake mutations',()=>{
 for(const label of ['Diagnosticar','Conocer','Decidir','Actuar','Medir'])assert.ok(mission.includes("'"+label+"'"),label);
 assert.match(mission,/EnterpriseCourseOperations org=\{data.organizationId\}/);
 assert.match(mission,/EnterpriseDevelopmentOperations org=\{data.organizationId\}/);
 assert.match(mission,/prefillId=\{selected\?\.id\?\?''\}/);
 assert.doesNotMatch(mission,/fetch\(|axios\(|localStorage|DEMO_|faker|Math\.random|simulad/);
 assert.match(mission,/El guardado no se considera exitoso hasta que el servidor lo confirma/);
});
test('decisions require server revalidation and consent; no synthetic scores',()=>{
 assert.match(mission,/capabilities\.prisma&&capabilities\.shared/);
 assert.match(mission,/vista:'decisiones',integrante:selected.id/);
 assert.match(mission,/no equivalen a métricas de desempeño laboral/);
 assert.match(mission,/const getSkills=.*count>=3/);
 assert.match(mission,/No se asigna puntuación cero por ausencia de evidencia/);
});
test('cohort history honors backend minimum group suppression and no replacement guesses',()=>{
 assert.match(mission,/timeline\.status==='ready'\?timeline\.buckets\[group\|\|'all'\]\?\?null:null/);
 assert.match(mission,/!evidence\?</);
 assert.match(mission,/umbral mínimo/);
 assert.match(mission,/Sin dato disponible/);
 assert.match(mission,/No se pudo consultar el histórico de evidencias/);
});
test('responsive design uses theme tokens and keyboard focus states',()=>{
 assert.match(css,/var\(--text\)/);
 assert.match(css,/var\(--surface/);
 assert.match(css,/var\(--accent/);
 assert.match(css,/focus-visible/);
 assert.match(css,/@media\(max-width:540px\)/);
 assert.match(mission,/aria-current=\{step===index\?'step':undefined\}/);
 assert.match(mission,/disabled=\{step===0\}/);
});
