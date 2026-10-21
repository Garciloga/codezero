import {test} from 'node:test';
import {strict as assert} from 'node:assert';
import {readFileSync} from 'node:fs';
const text=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('Mobile spacing stylesheet is the final imported visual layer',()=>{
  const imports=text('app/globals.css').match(/^@import .*;/gm);
  assert.ok(imports);
  assert.equal(imports.at(-1),'@import "./public-mobile-spacing-20261021.css";');
});
test('Two-row mobile header holds navigation and locale without jumping on menu open',()=>{
  const css=text('app/public-mobile-spacing-20261021.css');
  assert.match(css,/grid-template-areas:\s*"brand auth"\s*"navigation locale"/);
  assert.match(css,/\.public-header-inner:has\(\.public-mobile-menu\[open\]\) \.language-selector/);
  assert.match(css,/grid-area: locale/);
  assert.match(css,/min-height: 44px/);
});
test('Mobile hero font-size and sticky overlay have explicit overrides',()=>{
  const css=text('app/public-mobile-spacing-20261021.css');
  assert.match(css,/\.public-hero h1\s*\{[\s\S]*?font-size: clamp\(1\.85rem, 7\.2vw, 2\.26rem\)/);
  assert.match(css,/\.public-site \.public-header\s*\{[\s\S]*?position: relative/);
  assert.match(css,/\.public-home \.public-hero\s*\{[\s\S]*?padding-block: 22px 28px/);
});
