import {test} from 'node:test';
import {strict as assert} from 'node:assert';
import {readFileSync} from 'node:fs';
const text=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('Mobile spacing remains the last public-only layer before opt-in P0 experience',()=>{
  const imports=[...text('app/globals.css').matchAll(/@import "\.\/([^"]+)";/g)].map(m=>m[1]);
  const publicStyles=imports.filter(name=>/^public-[a-z-]+-\d{8}\.css$/.test(name));
  assert.equal(publicStyles.at(-1),'public-mobile-spacing-20261021.css');
  assert.equal(imports.at(-1),'garciloga-experience-p0.css');
  assert.equal(imports[imports.indexOf('public-mobile-spacing-20261021.css')+1],'garciloga-experience-p0.css');
  const p0=text('app/garciloga-experience-p0.css');
  assert.match(p0,/:where\(\.gx-home,\.detroid-player,\.mobile-lab-page\)/);
  assert.doesNotMatch(p0,/(?:^|\n)\s*\.public-header\s*\{/);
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
