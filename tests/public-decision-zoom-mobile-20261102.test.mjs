import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (path) => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const css = read('app/components/public-decision-explorer.css');
const component = read('app/components/public-decision-explorer.tsx');

test('public decision tree mobile zoom percentage has a stable compact size', () => {
  const mobile = css.slice(css.indexOf('@media screen and (max-width:600px)'));
  assert.match(mobile, /grid-template-columns:44px minmax\(0,1fr\) 44px/);
  assert.match(mobile, /\.public-prisma-tree \.ppt-zoom output\{[\s\S]*?font-size:clamp\(\.875rem,3\.6vw,1rem\)/);
  assert.match(mobile, /font-variant-numeric:tabular-nums;white-space:nowrap/);
  assert.match(mobile, /\.ppt-zoom button:last-child\{[\s\S]*?grid-column:1\/-1;[\s\S]*?font-size:\.875rem!important/);
  assert.match(mobile, /grid-template-columns:42px minmax\(0,1fr\) 42px/);
});

test('zoom interactions and fit-to-map action remain connected', () => {
  assert.match(component, /<output>\{Math\.round\(zoom\*100\)\}%<\/output>/);
  assert.match(component, /onClick=\{\(\)=>setZoom\(z=>Math\.max\(\.15,z-\.15\)\)\}/);
  assert.match(component, /onClick=\{\(\)=>setZoom\(z=>Math\.min\(1\.5,z\+\.15\)\)\}/);
  assert.match(component, /onClick=\{fit\}>\{t\.fit\}/);
});
