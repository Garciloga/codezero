import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { messageSection } from "../lib/localization/section.ts";

const script = readFileSync("scripts/localization-sections.mjs", "utf8");
const learning = script.match(/learning:\[([^\]]+)\]/)[1];

test("learning catalog follows its routes' imports, not every component", () => {
  assert.doesNotMatch(learning, /'app\/components'/);
});

test("personal development routes receive the learning translations", () => {
 for (const route of ['mi-evolucion','one-on-one','plan-90','project-proof','radar-profesional','suite-desarrollo']) {
  assert.equal(messageSection('/'+route),'learning');
  assert.ok(learning.includes("'app/"+route+"'"));
 }
});

test("impact report is translated entirely on the server before excluding client copy", () => {
 const page=readFileSync('app/teams/[organizationId]/impact/page.tsx','utf8');
 assert.match(script,/serverRenderedOnly=new Set\(\['app\/teams\/\[organizationId\]\/impact\/page\.tsx'/);
 assert.match(page,/import LocalizedContent from '\.\.\/\.\.\/\.\.\/components\/localization\/server'/);
 assert.match(page,/return <LocalizedContent><main/);
 assert.match(page,/<\/main><\/LocalizedContent>/);
 assert.doesNotMatch(page,/['"]use client['"]/);
});

test("every route sent to the learning catalog is scanned for it", () => {
  for (const route of ["inicio", "dashboard", "positions", "learn", "role-training", "competencies", "certificates", "community", "mentoring", "employment-kit", "workshops", "courses", "resources", "growth"]) {
    assert.equal(messageSection("/" + route), "learning", route);
    assert.match(learning, new RegExp("'app/" + route + "'"), route);
  }
});

test("practice pages use the focus catalog", () => {
  assert.equal(messageSection("/practice"), "focus");
  assert.match(script, /focus:\[[^\]]*'app\/practice'/);
});


test("internal routes load their own scanned catalog, not the public catalog", () => {
  for (const path of ["/internal/academic/courses", "/internal/academic/workshops", "/internal/command-center", "/internal/finance/alerts", "/internal/operations"]) {
    assert.equal(messageSection(path), "internal", path);
  }
  assert.match(script, /internal:\['app\/internal'\]/);
});

test("catalog and detail routes share the learning dictionary", () => {
  assert.equal(messageSection("/courses"), "learning");
  assert.equal(messageSection("/courses/customer-success"), "learning");
  assert.equal(messageSection("/growth/mobility"), "learning");
});

test("Analytics routes use their own localized client bundle rather than the public or learning catalog",()=>{
  for(const route of ["/analytics","/analytics/heatmap","/analytics/mobility","/analytics/trends","/analytics/reports"]){
    assert.equal(messageSection(route),"analytics",route);
  }
  const groups=script.match(/analytics:\[([^\]]+)\]/)?.[1]??"";
  for(const component of ["orbit-heatmap.tsx","orbit-mobility.tsx","orbit-activity-charts.tsx","orbit-business-trends.tsx","orbit-chart.tsx"]){
    assert.ok(groups.includes(component),component+" must contribute authored client strings");
  }
  assert.ok(script.includes("ANALYTICS_DTO_LABELS"));
  assert.match(script,/if\(group==='analytics'\)/);
  const api=readFileSync("app/api/localization/section/route.ts","utf8");
  assert.ok(api.includes("'analytics'"),"bounded section endpoint must accept Analytics");
  assert.ok(!script.includes("analytics:['app/components']"),"avoid unbounded global client bundle");
});
