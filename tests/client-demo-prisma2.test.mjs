import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const read=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");

test("private signed gate is preserved and allowed focus only affects presentation",()=>{
 const page=read("app/(public)/demo/cliente/[id]/[signature]/page.tsx");
 const admin=read("app/components/client-demo-links-manager.tsx");
 const links=read("lib/client-demo-links.ts");
 assert.match(page,/validateClientDemoLink\(id, signature\)/);
 assert.match(page,/claim_client_demo_visit/);
 assert.match(page,/searchParams/);
 assert.match(page,/includes\(options\?\.focus/);
 assert.match(page,/options\?\.modo === "guiado"/);
 assert.match(links,/timingSafeEqual/);
 assert.match(admin,/searchParams\.set\("focus",focus\)/);
 assert.match(admin,/searchParams\.set\("modo",mode\)/);
 assert.match(admin,/estos parámetros no son permisos/i);
});
test("PRISMA Atlas uses actual Detroid state and 24-node public engine",()=>{
 const atlas=read("app/components/client-demo-prisma-atlas.tsx");
 const model=read("lib/prisma-demo-v2.ts");
 assert.match(atlas,/PUBLIC_EXPANDED_SCENARIO as SCENARIO/);
 assert.match(atlas,/choiceEligible/);
 assert.match(atlas,/replay\(SCENARIO/);
 assert.match(atlas,/choice\.later/);
 assert.match(atlas,/hypothetical\.metrics/);
 assert.match(atlas,/commands\.slice\(0,-1\)/);
 assert.match(model,/PUBLIC_CHOICE_COMPETENCY_IMPACTS/);
 assert.doesNotMatch(atlas,/\bfetch\s*\(|\bstripe\b|\bsupabase\b/i);
});
test("PRISMA 2.0 presents linked employee, leader, mission, suite and 24-month paths",()=>{
 const app=read("app/components/client-demo-enterprise.tsx");
 const missions=read("app/components/client-demo-mission-control.tsx");
 for(const text of ["ClientDemoPrismaAtlas","ClientDemoMissionControl","ClientDemoSuite","DEMO_PEOPLE","DEMO_MONTHS","demoEvidence","demoImpact"])assert.ok(app.includes(text),text);
 assert.match(app,/perspective === "employee"/);
 assert.match(app,/onTeam=\{changeTeam\}/);
 assert.match(app,/aria-label="Áreas de la demostración empresarial"/);
 assert.match(missions,/DEMO_MISSIONS/);
 assert.match(missions,/role==="employee"/);
 assert.match(missions,/demoSkillAt\(p,2,month,commands,assignments\)/);
});
test("private preview cannot mutate company data or send payments",()=>{
 for(const path of ["app/components/client-demo-enterprise.tsx","app/components/client-demo-mission-control.tsx","app/components/client-demo-prisma-atlas.tsx"]){
  const file=read(path);
  assert.doesNotMatch(file,/\bfetch\s*\(|\baxios\b|XMLHttpRequest|\bcreateAdminSupabase\b/i,path);
 }
 for(const path of ["app/components/client-demo-enterprise.module.css","app/components/client-demo-prisma-atlas.module.css","app/components/client-demo-mission-control.module.css"]){
  const css=read(path);assert.match(css,/@media\(max-width:/);assert.match(css,/:focus-visible/);
 }
});
