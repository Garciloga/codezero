import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const home = read('app/(public)/page.tsx');
// home-readability-20261101.css was replaced by the design-system home layout.
const css = read('app/(public)/home.css') + read('app/design-system/public-components.css');
const tokens = read('app/design-system/tokens.css');
const switcherCss = read('app/components/workspace-switcher.module.css');
const switcher = read('app/components/workspace-switcher.tsx');

test('desktop public hero uses legible brand ink from the design-system tokens', () => {
 assert.ok(home.includes("import '../design-system/tokens.css'"));
 assert.ok(home.includes("import './home.css'"));
 assert.ok(tokens.includes('--gds-ink: var(--vivo-text'));
 assert.ok(tokens.includes('--gds-muted: var(--vivo-muted'));
 assert.match(css,/\.home-lead \{[\s\S]*?color: var\(--gds-ink\)/);
 assert.match(css,/\.gds-block \.btn\.secondary \{[\s\S]*?color: var\(--gds-ink\)/);
 assert.match(css,/\.launch-preview \{[\s\S]*?color: var\(--gds-ink\)/);
 assert.doesNotMatch(css, /!important\s*[;}]/, 'home.css declares nothing with !important');
 assert.ok(!css.includes('--vivo-sidebar-muted'));
});

test('expanded workspace switcher stacks options instead of spelling labels vertically', () => {
 assert.match(switcherCss,/\.options\{[^}]*grid-template-columns:minmax\(0,1fr\)/);
 assert.match(switcherCss,/\.optionLabel\{[^}]*overflow-wrap:break-word;word-break:normal;hyphens:none;white-space:normal/);
 assert.match(switcherCss,/\.options \.option\{[^}]*justify-content:flex-start/);
 assert.match(switcherCss,/@media\(max-width:900px\)\{/);
 assert.match(switcherCss,/:global\(\.vivo-shell\[data-menu-density="compact"\]\) \.optionLabel\{display:none\}/);
 assert.match(switcher,/platform:'Administrar Garciloga'/);
 assert.match(switcher,/aria-current=\{active\?'true':undefined\}/);
});

test('wide desktop home uses more of the screen without touching mobile', () => {
 assert.match(css,/@media screen and \(min-width: 1400px\)[\s\S]*?--gds-container: 1320px/);
 assert.match(css,/\.suite-card-grid \{ grid-template-columns: repeat\(4, minmax\(0, 1fr\)\); \}/);
 assert.match(css,/@media \(max-width: 1080px\)[\s\S]*?\.suite-card-grid \{ grid-template-columns: repeat\(2, minmax\(0, 1fr\)\); \}/);
 assert.ok(!/\.vivo-content|\.vivo-sidebar/.test(css), 'home styles never touch private shells');
});
