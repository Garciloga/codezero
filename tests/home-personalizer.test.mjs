import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const ui=readFileSync("app/components/home-personalizer.tsx","utf8");
const home=readFileSync("app/inicio/focus-home.tsx","utf8");
const css=readFileSync("app/home-personalizer.css","utf8");
const layout=readFileSync("app/layout.tsx","utf8");

test("personalized home wraps only the learner focus view, preserving main mission",()=>{
  assert.match(home,/<HomePersonalizer><div className="gx-home"/);
  assert.match(home,/<\/div><\/HomePersonalizer><\/LocalizedContent>/);
  assert.match(home,/className="gx-mission"/);
  assert.doesNotMatch(css,/data-home-(?:progress|quick-links|details)="false"[^\n]*\.gx-mission/);
});
test("layout offers exactly four optional settings and default visibility",()=>{
  for(const token of ["progress:true","quickLinks:true","details:true","compact:false"])assert.ok(ui.includes(token));
  assert.match(ui,/type="checkbox"/);
  assert.match(ui,/type="button" onClick=\{\(\)=>update\(\{\.\.\.DEFAULT\}\)\}/);
  assert.match(ui,/<fieldset disabled=\{!loaded\}>/);
});
test("browser preferences are per-account and do not touch server state",()=>{
  assert.match(ui,/document\.documentElement\.dataset\.appearanceKey/);
  assert.match(ui,/localStorage\.getItem\(storageKey\(\)\)/);
  assert.match(ui,/localStorage\.setItem\(storageKey\(\),JSON\.stringify\(next\)\)/);
  assert.doesNotMatch(ui,/fetch\(|supabase|service_role|\/api\/preferences/);
});
test("themes, four locales, mobile sizing and focus are addressed",()=>{
  assert.match(layout,/import "\.\/home-personalizer\.css"/);
  for(const locale of ["es","en","pt","fr"])assert.match(ui,new RegExp('\\b'+locale+':\\{'));
  assert.match(css,/var\(--vivo-surface\)/);
  assert.match(css,/focus-visible/);
  assert.match(css,/max-width:500px/);
});
