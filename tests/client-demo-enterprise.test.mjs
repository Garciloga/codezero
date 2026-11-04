import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const read=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");

test("existing signed customer link still gates the synthetic enterprise",()=>{
 const page=read("app/(public)/demo/cliente/[id]/[signature]/page.tsx");
 const shell=read("app/components/client-demo-experience.tsx");
 assert.match(page,/validateClientDemoLink\(id, signature\)/);
 assert.match(page,/claim_client_demo_visit/);
 assert.match(page,/<ClientDemoExperience focus=\{focus\} guided=\{guided\}\/>/);
 assert.match(shell,/<ClientDemoEnterprise initialFocus=\{focus\} guided=\{guided\}\/>/);
 assert.match(shell,/section==="inicio"/);
 assert.match(shell,/section==="planes"/);
});
test("PRISMA 2.0 uses unified data and engine for enterprise perspectives",()=>{
 const source=read("app/components/client-demo-enterprise.tsx");
 const model=read("lib/prisma-demo-v2.ts");
 assert.match(source,/PRISMA TECHNOLOGIES/);
 assert.match(source,/DEMO_PEOPLE/);
 assert.match(model,/DEMO_GROUPS\.flatMap/);
 assert.match(model,/team\*10\+index\+1/);
 for(const token of ["Customer Success A","Customer Success B","Cuentas comerciales","Soporte especializado","Producto y datos","Operaciones"])assert.ok(model.includes(token),token);
 for(const token of ["organigrama","equipo","competencias","decisiones","evolucion","estrategia","acciones","reporte","misiones","suite"])assert.ok(source.includes(token),token);
 for(const token of ["leader","employee","admin"])assert.ok(source.includes(token),token);
 assert.match(source,/Array\.from\(\{ length: DEMO_MONTHS \}/);
 assert.match(source,/demoSkillAt\(person,skill,at,commands,assignments\)/);
 assert.match(source,/visiblePeople\.map/);
});
test("demo operations are ephemeral, with no payment or company mutations",()=>{
 const source=read("app/components/client-demo-enterprise.tsx");
 assert.doesNotMatch(source,/\bfetch\s*\(|\bsupabase\b|\bstripe\b|axios\.|XMLHttpRequest|sendBeacon/i);
 assert.match(source,/setAssignments\(/);
 assert.match(source,/setAssignments\(\[\]\)/);
 assert.match(source,/perspective === "employee"/);
 assert.match(source,/Sin escritura/i);
});
test("responsive enterprise uses existing light/dark brand tokens",()=>{
 const css=read("app/components/client-demo-enterprise.module.css");
 assert.match(css,/@media\(max-width:740px\)/);
 assert.match(css,/@media\(max-width:1100px\)/);
 assert.match(css,/var\(--surface\)/);
 assert.match(css,/var\(--text\)/);
 assert.match(css,/:focus-visible/);
});
