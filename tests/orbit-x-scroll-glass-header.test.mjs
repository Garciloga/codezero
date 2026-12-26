import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const stylesheet = readFileSync(new URL('../app/orbit-x-scroll-glass-header-20261029.css', import.meta.url), 'utf8');
const shell = readFileSync(new URL('../app/components/vivo-shell.tsx', import.meta.url), 'utf8');
const layout = readFileSync(new URL('../app/layout.tsx', import.meta.url), 'utf8');

test('scroll state is shared and rAF-throttled on PC and Android WebView', () => {
  assert.match(shell, /setCompactHeader\(window\.scrollY>64\)/);
  assert.match(shell, /data-mobile-compact=\{compactHeader\?"true":undefined\}/);
  assert.match(shell, /window\.addEventListener\("scroll",onScroll,\{passive:true\}\)/);
  assert.match(layout, /import "\.\/orbit-x-scroll-glass-header-20261029\.css"/);
});
test('desktop and mobile header switch to glass without changing layout height', () => {
  assert.match(stylesheet, /min-width:\s*901px/);
  assert.match(stylesheet, /max-width:\s*900px/);
  assert.match(stylesheet, /data-mobile-compact="true"/);
  assert.match(stylesheet, /\.vivo-toolbar/);
  assert.match(stylesheet, /\.vivo-sidebar/);
  assert.match(stylesheet, /backdrop-filter:\s*blur/);
  assert.doesNotMatch(stylesheet, /\b(?:transform|height|padding-top|top):[^;]+;/);
});
test('open menu, accessibility modes and print revert to legible solid colors', () => {
  assert.match(stylesheet, /vivo-mobile-navigation\[open\]/);
  assert.match(stylesheet, /:focus-within/);
  assert.match(stylesheet, /prefers-reduced-motion:\s*reduce/);
  assert.match(stylesheet, /prefers-contrast:\s*more/);
  assert.match(stylesheet, /forced-colors:\s*active/);
  assert.match(stylesheet, /@media print/);
});
