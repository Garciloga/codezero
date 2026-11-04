import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (path) => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const css = read('app/launch-premium-polish-20261104.css');
const layout = read('app/layout.tsx');

test('launch polish is wired after the established navigation and appearance layers', () => {
  const imported = 'import \'./launch-premium-polish-20261104.css\';';
  assert.ok(layout.includes(imported), 'missing launch CSS import');
  for (const previous of [
    'garciloga-step1-experience-20261103.css',
    'suite-navigation-20261103.css',
    'mobile-typography-fit-20261102.css',
    'visual-quality-20261103.css',
  ]) {
    assert.ok(layout.indexOf(imported) > layout.indexOf(previous), previous);
  }
});

test('launch CSS stays a presentation-only layer with balanced blocks', () => {
  assert.equal((css.match(/{/g) || []).length, (css.match(/}/g) || []).length);
  assert.doesNotMatch(css, /!important|overflow-x:\s*(hidden|clip)|zoom:\s*\d|transform:\s*scale\(/);
  assert.doesNotMatch(css, /pointer-events:\s*none|display:\s*none/);
  assert.doesNotMatch(css, /@import|url\(/);
});

test('accessibility and user appearance remain first-class', () => {
  assert.match(css, /var\(--vivo-text/);
  assert.match(css, /var\(--vivo-surface/);
  assert.match(css, /var\(--vivo-primary/);
  assert.match(css, /var\(--user-accent/);
  assert.match(css, /:focus-visible/);
  assert.match(css, /@media \(forced-colors:active\)/);
  assert.match(css, /@media \(prefers-reduced-motion:reduce\)/);
  assert.match(css, /@media screen and \(max-width:640px\)/);
  assert.match(css, /font-variant-numeric:tabular-nums/);
});

test('public, login, private role panels, Harkat, finance and PRISMA are covered', () => {
  for (const exactSelector of [
    '.public-site .wrap.public-home',
    '.public-site .public-login',
    '.vivo-content main.wrap',
    '.vivo-sidebar nav a',
    '.vivo-content .admin-workspace',
    '.crm-x.crm-owner-ui',
    '.crm-owner-ui .crm-table-wrap',
    '.vivo-content .finops-page',
    '.finops-page .finance-nav',
    '.g26-teams-page',
    '.competency-matrix-scroll',
    '.public-site .public-prisma-tree',
  ]) {
    assert.ok(css.includes(exactSelector), 'missing polish coverage: ' + exactSelector);
  }
});

test('long data tables remain scrollable without forcing the page to overflow', () => {
  assert.match(css, /\.crm-owner-ui \.crm-table-wrap\{[\s\S]*?overflow-x:auto/);
  assert.match(css, /overscroll-behavior-inline:contain/);
  assert.match(css, /\.vivo-content\s+:is\(\.competency-matrix-scroll,\.inicio-table,\.vivo-table-scroll,\.usage-table\)/);
});
