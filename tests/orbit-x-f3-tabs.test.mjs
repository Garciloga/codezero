import test from "node:test";
import assert from "node:assert/strict";
import {renderMobileTabs} from "./helpers/render-mobile-tabs.mjs";

const ORG="00000000-0000-4000-8000-000000000001";

test("F3 tabs fail closed without an explicit Teams permission",()=>{
 const html=renderMobileTabs({orgId:ORG,roleTrainingActive:true});
 assert.ok(!html.includes('href="/teams/'));
 assert.ok(!html.includes('aria-label="Equipo"'));
 // Rediseño móvil A: con empresa, el tercer lugar es «Mi trabajo»; Mi ruta sigue en «Más».
 assert.ok(html.includes('href="/mi-trabajo"'));
 assert.equal((html.match(/<a /g)??[]).length,3);
 assert.ok(html.includes('class="gx-mobile-more"'));
});

test("F3 preserves personal route and shows scoped team navigation only in team context",()=>{
 const personal=renderMobileTabs({orgId:ORG,teamTabAllowed:true,roleTrainingActive:true,workspace:'personal',pathname:'/positions'});
 assert.ok(personal.includes('href="/mi-trabajo"'));
 assert.ok(!personal.includes('href="/teams/'));
 const team=renderMobileTabs({orgId:ORG,teamTabAllowed:true,roleTrainingActive:true,workspace:'team',pathname:"/teams/"+ORG+"/people"});
 assert.ok(team.includes('href="/teams/'+ORG+'"'));
 assert.ok(team.includes('aria-label="Equipo"'));
 assert.ok(team.includes('href="/inicio?vista=alumno"'));
 assert.equal((team.match(/aria-current="page"/g)??[]).length,1);
});

test("F3 tabs immediately fall back to personal routes when authorization is revoked",()=>{
 const html=renderMobileTabs({orgId:ORG,teamTabAllowed:false,roleTrainingActive:true,workspace:'team',pathname:"/teams/"+ORG+"/people"});
 assert.ok(!html.includes('href="/teams/'));
 assert.ok(html.includes('href="/mi-trabajo"'));
 assert.ok(!html.includes('aria-current="page"'));
});

test("F3 tabs keep personal navigation for users without an organization",()=>{
 const html=renderMobileTabs({orgId:null,teamTabAllowed:true,roleTrainingActive:false,pathname:"/pasaporte"});
 assert.ok(!html.includes('href="/teams/'));
 assert.ok(html.includes('href="/pasaporte"'));
 assert.equal((html.match(/aria-current="page"/g)??[]).length,1);
});

test("F3 tabs do not expose disabled course destinations",()=>{
 const html=renderMobileTabs({orgId:null,coursesEnabled:false,pathname:"/practicar"});
 assert.ok(html.includes('href="/practicar"'));
 assert.ok(!html.includes('href="/courses"'));
 assert.equal((html.match(/aria-current="page"/g)??[]).length,1);
});

test("F3 Prisma dock entry depends on the existing feature flag",()=>{
 const inactive=renderMobileTabs({prismaActive:false});
 const active=renderMobileTabs({prismaActive:true,pathname:"/detroid/experiencia"});
 // Prisma y Comunidad viven en «Más» (menú del shell, con su propio flag); nunca como pestaña falsa.
 assert.ok(!inactive.includes('href="/detroid"'));
 assert.ok(!active.includes('href="/detroid"'));
 assert.ok(!active.includes('href="/community"'));
 assert.match(active,/aria-label="Aprender"[^>]*aria-current="page"|aria-current="page"[^>]*aria-label="Aprender"/);
 assert.equal((active.match(/aria-current="page"/g)??[]).length,1);
});

test("F3 mobile labels remain available across four locales in both workspaces",()=>{
 const teamLabel={es:'Equipo',en:'Team',pt:'Equipe',fr:'Équipe'};
 for(const locale of ["es","en","pt","fr"]){
  const personal=renderMobileTabs({locale,orgId:ORG,teamTabAllowed:true,prismaActive:true,workspace:'personal'});
  assert.equal((personal.match(/<a /g)??[]).length,3,locale);
  assert.ok(personal.includes('class="gx-mobile-more"'),locale);
  const team=renderMobileTabs({locale,orgId:ORG,teamTabAllowed:true,prismaActive:true,workspace:'team'});
  assert.equal((team.match(/<a /g)??[]).length,4,locale);
  assert.ok(team.includes('href="/teams/'+ORG+'"'),locale);
  assert.ok(team.includes('aria-label="'+teamLabel[locale]+'"'),locale);
 }
});

test("F3 company and platform menus require separate privileges",()=>{
 const company=renderMobileTabs({orgId:ORG,workspace:'company',companyTabAllowed:true});
 assert.ok(company.includes('href="/inicio?vista=empresa"'));
 assert.ok(company.includes('href="/teams/'+ORG+'/academy"'));
 const revoked=renderMobileTabs({orgId:ORG,workspace:'company',companyTabAllowed:false});
 assert.ok(!revoked.includes('href="/teams/'+ORG+'/impact"'));
 const platform=renderMobileTabs({workspace:'platform',platformTabAllowed:true});
 assert.ok(platform.includes('href="/inicio?vista=admin"'));
 const forbidden=renderMobileTabs({workspace:'platform',platformTabAllowed:false});
 assert.ok(!forbidden.includes('href="/admin/clients"'));
});
