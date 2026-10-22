import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const layout = fs.readFileSync('app/layout.tsx','utf8');
const css = fs.readFileSync('app/mobile-vertical-safearea-20261022.css','utf8');

test('load a final mobile spacing layer after the dashboard theme', () => {
  assert.ok(layout.indexOf('orbit-premium-dashboard-20261021.css') < layout.indexOf('mobile-vertical-safearea-20261022.css'));
});
test('reserve bottom navigation exactly once, without an extra Inicio spacer', () => {
  assert.match(css,/\.vivo-shell\s*\{\s*padding-bottom:\s*calc\(76px \+ env\(safe-area-inset-bottom, 0px\)\)/);
  assert.match(css,/main\.wrap\.inicio-page\s*\{\s*padding-bottom:\s*18px/);
});
test('protect header, toolbar, side navigation and tab controls from system bars', () => {
  assert.match(css,/\.public-header-inner\s*\{\s*padding-top:\s*calc\(8px \+ env\(safe-area-inset-top, 0px\)\)/);
  assert.match(css,/\.vivo-shell > \.vivo-sidebar\s*\{\s*padding-top:\s*calc\(16px \+ env\(safe-area-inset-top, 0px\)\)/);
  assert.match(css,/\.vivo-content > \.vivo-toolbar\s*\{\s*padding-top:\s*calc\(14px \+ env\(safe-area-inset-top, 0px\)\)/);
  assert.match(css,/\.garciloga-mobile-tabs\s*\{\s*padding-bottom:\s*calc\(6px \+ env\(safe-area-inset-bottom, 0px\)\)/);
});
