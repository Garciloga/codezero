import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { messageSection } from "../lib/localization/section.ts";

const script = readFileSync("scripts/localization-sections.mjs", "utf8");
const learning = script.match(/learning:\[([^\]]+)\]/)[1];

test("learning catalog follows its routes' imports, not every component", () => {
  assert.doesNotMatch(learning, /'app\/components'/);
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

test('the general error page ships its translation with every client section',()=>{
 const common=script.match(/[{,]common:\[([^\]]*)\]/)?.[1]??'';
 assert.match(common,/'app\/error\.tsx'/);
 for(const locale of ['en','pt','fr']){
  const catalog=JSON.parse(readFileSync(`lib/localization/${locale}-ui.json`,'utf8'));
  for(const key of ['Algo no salió como esperábamos','Puedes volver a intentarlo. Si el problema continúa, regresa a tu panel.','Reintentar'])assert.ok(catalog[key]&&catalog[key]!==key,`${locale}: ${key}`);
 }
});
