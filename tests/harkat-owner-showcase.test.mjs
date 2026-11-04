import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {
 HARKAT_MODULES,SHOWCASE_CASES,SHOWCASE_CANDIDATES,SHOWCASE_COMPANY,
 SHOWCASE_AGENDA,SHOWCASE_DEMAND,SHOWCASE_SKILLS
} from "../lib/harkat/demo-showcase.ts";
const file=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");

test("all 15 operations have one distinct navigation destination and correct priorities",()=>{
 assert.equal(HARKAT_MODULES.length,15);
 assert.deepEqual(HARKAT_MODULES.map(x=>x.id),Array.from({length:15},(_,i)=>i+1));
 assert.equal(new Set(HARKAT_MODULES.map(x=>x.key)).size,15);
 assert.equal(HARKAT_MODULES.filter(x=>x.priority==="P0").length,9);
 assert.equal(HARKAT_MODULES.filter(x=>x.priority==="P1").length,5);
 assert.equal(HARKAT_MODULES.filter(x=>x.priority==="P2").length,1);
});
test("synthetic demo has consistent employers, cases, people, evidence, appointments and finances",()=>{
 assert.equal(SHOWCASE_COMPANY.id,"demo-aurora");
 assert.equal(SHOWCASE_CASES.length,3);
 assert.equal(SHOWCASE_CANDIDATES.length,6);
 assert.equal(SHOWCASE_SKILLS.length,6);
 assert.equal(SHOWCASE_AGENDA.length,4);
 assert.ok(SHOWCASE_DEMAND.length>=3);
 const pool=new Map(SHOWCASE_CANDIDATES.map(x=>[x.id,x]));
 for(const request of SHOWCASE_CASES){
  assert.ok(request.candidateIds.length>=2&&request.candidateIds.length<=5);
  assert.ok(request.timeline.length>=3);
  assert.ok(request.costs.every(x=>Number.isFinite(x.amount)&&x.amount>=0));
  assert.ok(request.paid<=request.fee);
  assert.ok(request.candidateIds.every(x=>pool.has(x)));
  if(request.offerCandidate)assert.ok(request.candidateIds.includes(request.offerCandidate));
 }
 for(const person of SHOWCASE_CANDIDATES){
  assert.equal(person.skills.length,SHOWCASE_SKILLS.length);
  assert.ok(person.skills.every(x=>x>=0&&x<=100));
  assert.ok(person.scorecard.length>=3&&person.scorecard.every(s=>s.rating>=1&&s.rating<=5));
  assert.ok(person.evidence.length>=2);
  assert.match(person.consent,/ficticio/);
 }
});
test("owner route enforces role and does not query or write customer data",()=>{
 const route=file("app/admin/crm/headhunting/demostracion/page.tsx");
 assert.match(route,/staff\.profile\.role!=="owner"/);
 assert.match(route,/await supportSession\(\)/);
 assert.match(route,/notFound\(\)/);
 assert.match(route,/force-dynamic/);
 assert.doesNotMatch(route,/createAdminSupabase|\.insert\(|\.update\(|\.delete\(/);
});
test("showcase is an ephemeral client simulation, with original client-demo component",()=>{
 const s=file("app/admin/crm/headhunting/demostracion/harkat-owner-showcase.tsx");
 for(const m of HARKAT_MODULES)assert.ok(s.includes('tab==="'+m.key+'"'),"Missing module "+m.key);
 assert.match(s,/ClientDemoEnterprise initialFocus="talent"/);
 assert.match(s,/useState\("cs"\)/);
 assert.match(s,/role="note"/);
 assert.match(s,/SIMULACIÓN/);
 assert.doesNotMatch(s,/fetch\(|axios\(|supabase|createAdminSupabase|<form|action="\/api\//);
});
test("private Harkat dashboard points to the sample without replacing live metrics",()=>{
 const page=file("app/admin/crm/headhunting/page.tsx");
 assert.match(page,/href="\/admin\/crm\/headhunting\/demostracion"/);
 assert.match(page,/\.from\('talent_employer_requests'\)/);
 assert.match(page,/role!=='owner'/);
});
test("visual theme remains responsive and shares Garciloga light and dark tokens",()=>{
 const css=file("app/admin/crm/headhunting/demostracion/showcase.module.css");
 assert.match(css,/var\(--vivo-text/);
 assert.match(css,/var\(--vivo-surface/);
 assert.match(css,/@media\(max-width:600px\)/);
 assert.match(css,/\.heatTable/);
 assert.match(css,/\.decisionTree/);
});
