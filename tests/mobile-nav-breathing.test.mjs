import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const css=fs.readFileSync(new URL('../app/mobile-nav-breathing-20261022.css',import.meta.url),'utf8');
const layout=fs.readFileSync(new URL('../app/layout.tsx',import.meta.url),'utf8');
const tabs=fs.readFileSync(new URL('../app/components/mobile-tabs.tsx',import.meta.url),'utf8');

test('mobile nav groups remain scrollable, accessible and separated without hiding routes',()=>{
  assert.match(layout,/import "\.\/mobile-nav-breathing-20261022\.css"/);
  assert.match(css,/max-height: min\(62dvh, 540px\)/);
  assert.match(css,/overflow-y: auto/);
  assert.match(css,/min-height: 44px/);
  assert.match(css,/min-height: 46px/);
  assert.doesNotMatch(css,/display:\s*none[^;]*;\s*\/\* hide navigation/i);
});
test('bottom nav has four equal targets and preserves native system insets',()=>{
  assert.match(css,/grid-template-columns: repeat\(4, minmax\(0, 1fr\)\)/);
  assert.match(css,/min-height: 60px/);
  assert.match(css,/data-native-insets="true"/);
  assert.match(tabs,/const paths=\["\/inicio\?vista=alumno","\/practicar","\/pasaporte","\/profile"\]/);
});
