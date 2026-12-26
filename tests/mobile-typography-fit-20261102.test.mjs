import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";

const read=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");
const css=read("app/mobile-typography-fit-20261102.css");
const layout=read("app/layout.tsx");
const page=read("app/(public)/programas/page.tsx");
const explorer=read("app/components/public-program-explorer.tsx");

test("mobile typography fix is wired after prior visual layers",()=>{
  const previous=layout.indexOf('import "./public-premium-asymmetric-menu-20261102.css";');
  const current=layout.indexOf('import "./mobile-typography-fit-20261102.css";');
  assert.ok(previous>=0 && current>previous);
  assert.match(css,/@media screen and \(max-width:767px\)/);
  assert.doesNotMatch(css,/@media[^\n]*min-width:768px/);
  assert.equal((css.match(/{/g)||[]).length,(css.match(/}/g)||[]).length);
});

test("real Programas notice, diagnostic and search controls are present and fitted",()=>{
  for(const cls of ["program-catalog","program-beta-notice","program-diagnostic-link"]){
    assert.ok(page.includes(cls),cls);
    assert.match(css,new RegExp("\\."+cls.replace(/-/g,"\\-")));
  }
  for(const cls of ["public-program-explorer__search","public-program-explorer__summary","program-catalog-grid"]){
    assert.ok(explorer.includes(cls),cls);
    assert.ok(css.includes(cls),cls);
  }
  assert.match(css,/font-size:clamp\(\.9375rem,3\.8vw,1rem\)/);
  assert.match(css,/font-size:16px; \/\* Avoid Android\/iOS zoom on focus/);
});

test("copy wraps without artificial syllable breaks or clipped card heights",()=>{
  assert.match(css,/hyphens:none/);
  assert.match(css,/overflow-wrap:break-word/);
  assert.match(css,/word-break:normal/);
  assert.match(css,/grid-template-columns:minmax\(0,1fr\)/);
  assert.match(css,/height:auto/);
  assert.match(css,/min-height:44px/);
  assert.doesNotMatch(css,/overflow-x:\s*(hidden|clip)/);
  assert.doesNotMatch(css,/zoom:|transform:scale|font-size:\s*0/);
});

test("desktop and brand colors stay untouched; high-contrast remains supported",()=>{
  assert.match(css,/html\[data-design="vivo"\] \.public-site \.program-catalog/);
  assert.match(css,/var\(--vivo-primary\)/);
  assert.match(css,/@media \(forced-colors:active\)/);
  assert.doesNotMatch(css,/\.public-header|\.garciloga-mobile-tabs|\.gx-support-trigger/);
  assert.doesNotMatch(css,/#[0-9a-fA-F]{6}/);
});
