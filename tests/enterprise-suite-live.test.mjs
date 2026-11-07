import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const read=(path)=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const route=read('app/teams/[organizationId]/suite-360/page.tsx');
const component=read('app/components/enterprise/enterprise-suite-360.tsx');
const css=read('app/components/enterprise/enterprise-suite-360.module.css');
const home=read('app/teams/[organizationId]/page.tsx');

test('live enterprise command is tenant-scoped, role-gated and uses existing RLS projection',()=>{
 assert.match(route,/requireOrganization\(org,LEADERS\)/);
 assert.match(route,/loadOrganizationCommand\(session,'all'\)/);
 assert.match(route,/enterpriseIntelligence\(command\)/);
 assert.match(route,/dynamic='force-dynamic'/);
 assert.doesNotMatch(route,/createAdminSupabase|serviceRole|service_role/);
 assert.doesNotMatch(route,/DEMO_CAUSAL_NODES|client-demo-enterprise|faker/i);
});
test('production staff entry point exposes live suite to authorized management',()=>{
 assert.match(home,/management(?:&&<div|\?<>)/); // entry stays gated by management (hero actions or legacy row)
 assert.match(home,/\/suite-360/);
 assert.match(route,/session\.own\.role/);
});
test('real enterprise operations reach existing data-backed routes without demo local mutations',()=>{
 for(const segment of [
   "'/plans'","'/courses'","'/one-on-ones'","'/mentoring-sessions'",
   "'/succession'","'/training-campaigns'","'/monthly?month='",
   "'/analytics/prisma/equipo/decisiones?empresa='",
   "'/talent/empresa/'",
 ]) assert.ok(component.includes(segment),segment);
 assert.doesNotMatch(component,/\bfetch\s*\(|supabase\.|axios\.|XMLHttpRequest|localStorage|sessionStorage/);
 assert.match(component,/p\.href/);
 assert.match(component,/ExistingOrganizationExplorer/);
 assert.match(component,/showInteractiveMap&&/);
 assert.match(component,/capabilities\.shared/);
 assert.match(component,/capabilities\.succession/);
});
test('unmeasured skills and historic outcomes are never fabricated',()=>{
 assert.match(component,/ACTIVE_SKILL_MIN=3/);
 assert.match(component,/person\.skills\?\?\[\]/);
 assert.match(component,/Sin evidencia revisada suficiente/);
 assert.match(component,/No se interpolan porcentajes/);
 assert.match(component,/No se muestran celdas con menos de tres personas/);
 assert.match(route,/No se muestran indicadores estimados/);
 assert.match(route,/prismaAnalyticsEnabled\(\)/);
});
test('responsive Garciloga theme, contrast and keyboard controls have mobile support',()=>{
 assert.match(css,/var\(--text\)/);
 assert.match(css,/var\(--suite-green\)/);
 assert.match(css,/@media\(max-width:780px\)/);
 assert.match(css,/@media\(max-width:540px\)/);
 assert.match(css,/:focus-visible/);
 assert.match(component,/aria-current/);
 assert.match(component,/aria-label/);
});
