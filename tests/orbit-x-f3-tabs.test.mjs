import test from "node:test";
import assert from "node:assert/strict";
import {renderMobileTabs} from "./helpers/render-mobile-tabs.mjs";

const ORG="00000000-0000-4000-8000-000000000001";

test("F3 tabs fail closed without an explicit Teams permission",()=>{
 const html=renderMobileTabs({orgId:ORG,roleTrainingActive:true});
 assert.ok(!html.includes('href="/teams/'));
 assert.ok(!html.includes('aria-label="Equipos"'));
 assert.ok(html.includes('href="/positions?organization_id='+ORG+'"'));
 assert.equal((html.match(/<a /g)??[]).length,5);
});

test("F3 tabs honor an explicit Teams authorization without adding new links",()=>{
 const html=renderMobileTabs({orgId:ORG,teamTabAllowed:true,roleTrainingActive:true,pathname:"/teams/"+ORG+"/people"});
 assert.ok(html.includes('href="/teams/'+ORG+'"'));
 assert.ok(html.includes('aria-label="Equipos"'));
 assert.equal((html.match(/aria-current="page"/g)??[]).length,1);
});

test("F3 tabs immediately fall back to personal routes when authorization is revoked",()=>{
 const html=renderMobileTabs({orgId:ORG,teamTabAllowed:false,roleTrainingActive:true,pathname:"/teams/"+ORG+"/people"});
 assert.ok(!html.includes('href="/teams/'));
 assert.ok(html.includes('href="/positions?organization_id='+ORG+'"'));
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
 assert.ok(inactive.includes('href="/community"'));
 assert.ok(!inactive.includes('href="/detroid"'));
 assert.ok(active.includes('href="/detroid"'));
 assert.ok(!active.includes('href="/community"'));
 assert.equal((active.match(/aria-current="page"/g)??[]).length,1);
});

test("F3 mobile labels stay available in all four existing locales",()=>{
 for(const locale of ["es","en","pt","fr"]){
  const html=renderMobileTabs({locale,orgId:ORG,teamTabAllowed:true,prismaActive:true});
  assert.equal((html.match(/<a /g)??[]).length,5,locale);
  assert.ok(html.includes('href="/teams/'+ORG+'"'),locale);
  assert.ok(html.includes('aria-label="Prisma"'),locale);
 }
});
