import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";

const guide=readFileSync("app/components/first-visit-guide.tsx","utf8");
const personalized=readFileSync("app/components/home-personalizer.tsx","utf8");
const layout=readFileSync("app/layout.tsx","utf8");
const styles=readFileSync("app/first-visit-guide.css","utf8");

test("UX-10 appears in existing learner home, not public routes",()=>{
  assert.match(personalized,/import FirstVisitGuide from "\.\/first-visit-guide"/);
  assert.match(personalized,/<FirstVisitGuide\/>/);
  assert.match(layout,/import "\.\/first-visit-guide\.css"/);
  assert.doesNotMatch(guide,/fetch\(|supabase|service_role|navigator\.sendBeacon/);
});
test("the welcome tour supports all four user locales",()=>{
  for(const locale of ["es","en","pt","fr"])assert.match(guide,new RegExp("\\b"+locale+":\\{"));
  assert.match(guide,/words\.steps\[step\]/);
  assert.match(guide,/step===words\.steps\.length-1/);
  assert.match(guide,/onClick=\{close\}/);
});
test("dismissal is durable and scoped to account without server writes",()=>{
  assert.match(guide,/document\.documentElement\.dataset\.appearanceKey/);
  assert.match(guide,/garciloga\.first-visit\.v1:/);
  assert.match(guide,/localStorage\.getItem\(key\)/);
  assert.match(guide,/localStorage\.setItem\(key,"done"\)/);
  assert.match(guide,/if\(key\)localStorage/);
});
test("keyboard and compact screens have accessible controls",()=>{
  assert.match(guide,/aria-expanded=\{open\}/);
  assert.match(guide,/aria-live="polite"/);
  assert.match(guide,/aria-labelledby="gx-tour-title"/);
  assert.match(guide,/heading\.current\?\.focus\(\)/);
  assert.match(styles,/focus-visible/);
  assert.match(styles,/max-width:420px/);
  assert.match(styles,/prefers-reduced-motion:reduce/);
  assert.match(styles,/min-height:44px/);
});
test("manager and company homes get their own guide per organization",()=>{
  const enterprise=readFileSync("app/components/enterprise-home-personalizer.tsx","utf8");
  assert.match(enterprise,/<FirstVisitGuide audience=\{view\} organizationId=\{organizationId\}\/>/);
  for(const audience of ["manager","company"])assert.match(guide,new RegExp("\\b"+audience+":\\{"));
  assert.match(guide,/encodeURIComponent\(organizationId\)\+":"\+audience/);
  // Learner key stays as before so finished guides are not shown again.
  assert.match(guide,/audience==="learner" \? "garciloga\.first-visit\.v1:"\+account :/);
  assert.match(guide,/No evalúa desempeño ni decide ascensos/);
});
