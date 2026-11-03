import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const home = read('app/(public)/page.tsx');
const css = read('app/(public)/home-readability-20261101.css');
const switcherCss = read('app/components/workspace-switcher.module.css');
const switcher = read('app/components/workspace-switcher.tsx');

test('desktop public hero uses legible ink for headings, paragraphs and its interactive panel', () => {
 assert.match(home,/import '\.\/home-readability-20261101\.css'/);
 assert.match(css,/--home-ink:var\(--vivo-text/);
 assert.match(css,/--home-muted:var\(--vivo-muted/);
 assert.match(css,/\.public-hero h1,[\s\S]*\.public-hero \.public-eyebrow/);
 assert.match(css,/\.public-hero>div>p:not\(\.public-eyebrow\)\{[\s\S]*color:var\(--home-ink\)/);
 assert.match(css,/\.public-hero>div>p\.muted\{[\s\S]*color:var\(--home-muted\)/);
 assert.match(css,/\.public-hero \.launch-preview :is\(h2,h3,summary,p,strong\)/);
 assert.match(css,/\.public-hero \.btn\.secondary\{[\s\S]*color:var\(--home-ink\)/);
 assert.doesNotMatch(css,/color:var\(--vivo-sidebar-muted\)/);
});

test('desktop public header is readable and uses bounded two-row navigation', () => {
 assert.match(css,/@media screen and \(min-width:1024px\)/);
 assert.match(css,/\.public-site:has\(\.public-home\) \.public-header-inner\{[\s\S]*grid-template-areas:"brand locale auth" "navigation navigation navigation"/);
 assert.match(css,/\.public-site:has\(\.public-home\) \.public-header\{[\s\S]*var\(--vivo-surface,#fffdfa\) 97%/);
 assert.match(css,/\.public-header-inner>\.public-desktop-nav\{[\s\S]*grid-area:navigation/);
 assert.match(css,/@media\(prefers-contrast:more\),\(forced-colors:active\)/);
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

test('wide desktop landing expands consistently without touching mobile layout', () => {
 assert.match(css, /@media screen and \(min-width:1200px\)/);
 assert.match(css, /\.public-site:has\(\.public-home\)\{\s*--ancho-publico:1440px/);
 assert.match(css, /\.public-home \.public-hero\{[\s\S]*?grid-template-columns:minmax\(0,1\.08fr\) minmax\(0,\.92fr\)/);
 assert.match(css, /\.public-home \.public-hero h1\{[\s\S]*?max-width:22ch/);
 assert.match(css, /\.public-home \.public-hero \.public-actions\{[\s\S]*?margin-block:20px 10px/);
 const desktopEnhancement = css.split('/* 2026-11-03: Let the homepage use desktop screens')[1];
 assert.ok(desktopEnhancement);
 assert.doesNotMatch(desktopEnhancement, /max-width:767px|\.g26-mobile-home/);
});

test('desktop home uses the wider real main container without altering mobile or private shells', () => {
 const enhancement = css.split('/* Wide desktop follow-up (2026-11-03):')[1];
 assert.ok(enhancement,'wide desktop override must be present');
 assert.match(enhancement, /@media screen and \(min-width:1200px\)/);
 assert.match(enhancement, /\.public-site main\.wrap\.public-home\s*\{[\s\S]*?width:calc\(100% - clamp\(40px,5\.5vw,112px\)\)/);
 assert.match(enhancement, /\.public-site main\.wrap\.public-home\s*\{[\s\S]*?max-width:1480px/);
 assert.match(enhancement, /\.public-site main\.wrap\.public-home > \.public-hero\s*\{[\s\S]*?grid-template-columns:minmax\(0,1\.04fr\) minmax\(0,\.96fr\)/);
 assert.match(enhancement, /@media screen and \(min-width:1400px\)/);
 assert.match(enhancement, /\.suite-card-grid\s*\{[\s\S]*?grid-template-columns:repeat\(4,minmax\(0,1fr\)\)/);
 assert.match(enhancement, /\.public-site:has\(\.public-home\) \.public-header \.public-header-inner\.public-header-layout/);
 assert.doesNotMatch(enhancement, /max-width:767px|\.vivo-content|\.vivo-sidebar|\.g26-mobile-home/);
});
