import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const css=readFileSync(new URL('../app/desktop-readability-fix-20261024.css',import.meta.url),'utf8');
const layout=readFileSync(new URL('../app/layout.tsx',import.meta.url),'utf8');
const shell=readFileSync(new URL('../app/components/vivo-shell.tsx',import.meta.url),'utf8');

test('desktop-specific fix is loaded after glass theme layers',()=>{
  assert.ok(layout.indexOf('desktop-readability-fix-20261024.css')>layout.indexOf('glass-enterprise.css'));
  assert.match(css,/@media \(min-width: 901px\)/);
  assert.match(css,/max-width: none/);
  assert.match(css,/main\.wrap\.gx-page/);
});

test('compact menu has the real mark and an icon-only search control',()=>{
  assert.match(shell,/import AnimatedBrand from "\.\/animated-brand"/);
  assert.match(shell,/<span className="vivo-compact-mark" aria-hidden="true"><AnimatedBrand compact\/><\/span>/);
  assert.match(readFileSync(new URL('../app/components/animated-brand.tsx',import.meta.url),'utf8'),/BrandMark/);
  assert.match(shell,/className="vivo-compact-mark"/);
  assert.match(css,/\[data-menu-density="compact"\] \.vivo-logo > \.brand-logo/);
  assert.match(css,/\[data-menu-density="compact"\] \.vivo-search-slot \.gx-search-trigger > span:not\(\.gx-search-icon\)/);
  assert.match(css,/\[data-menu-density="compact"\] \.vivo-sidebar nav a > span/);
  assert.match(shell,/aria-label=\{desktopCompact \? "Expandir menú lateral"/);
});

test('light glass surfaces restore readable text without changing dark palette',()=>{
  assert.match(css,/html\[data-design="vivo"\]:not\(\[data-appearance="dark"\]\) \.vivo-content \.gx-mission/);
  assert.match(css,/\.gx-mission :is\(h1, h2, h3\)[^}]*color: var\(--vivo-text\)/s);
  assert.match(css,/\.gx-mission :is\(p, small, \.gx-eyebrow\)[^}]*color: var\(--vivo-muted\)/s);
  assert.match(css,/\.inicio-next :is\(h2, \.inicio-muted, \.inicio-next-label\)[^}]*color: var\(--vivo-text\)/s);
});

test('authenticated desktop fills all four viewport edges, including Inicio',()=>{
  assert.match(css, /@media screen and \(min-width: 901px\)/);
  const rule=css.match(/html\[data-design="vivo"\] \.vivo-shell\s*\{([^}]+)\}/)?.[1]??'';
  for(const property of [
    'width: 100%;','min-height: 100dvh;','margin: 0;','border: 0;',
    'border-radius: 0;','box-shadow: none;','overflow: visible;'
  ]) assert.ok(rule.includes(property),property);
  assert.doesNotMatch(rule,/calc\(100% -/);
  assert.match(css,/\.vivo-shell > \.vivo-sidebar\s*\{[^}]*height: 100dvh;[^}]*border-radius: 0;/s);
  assert.match(css,/\.vivo-shell > \.vivo-content\s*\{[^}]*min-height: 100dvh;/s);
  assert.match(css,/main\.wrap\.inicio-page\s*\{[^}]*width: 100%;/s);
  assert.match(css,/\[data-menu-density="compact"\]/);
});


test('desktop Inicio ends after its last widget without stacked bottom padding',()=>{
  assert.match(css, /@media screen and \(min-width: 901px\)/);
  assert.match(css, /html\[data-design="vivo"\] \.vivo-shell \.vivo-content main\.wrap\.inicio-page\s*\{\s*padding-bottom: 12px;/);
  assert.match(css, /html\[data-design="vivo"\] \.vivo-content main\.inicio-page > \.inicio\s*\{\s*padding-bottom: 0;/);
  assert.match(css, /\.gx-home > \.gx-details:last-child\s*\{[^}]*margin-bottom: 0;[^}]*padding-bottom: 0;/s);
  assert.match(css, /\.gx-dashboard-widget\[data-widget-id="skills"\]:last-child\s*\{\s*grid-column: 1 \/ -1;/);
  assert.match(css, /@media screen and \(min-width: 1100px\)/);
  assert.ok(!css.includes('html[data-design="vivo"] body { padding-bottom: 0'), 'global body must not lose safe-area padding');
});

test('fixed support launcher stays above the dock without creating page-level scroll tails',()=>{
  const supportCss=readFileSync(new URL('../app/support-launcher.css',import.meta.url),'utf8');
  assert.match(supportCss,/\.gx-support-trigger\s*\{[^}]*position:fixed;/);
  assert.match(supportCss,/var\(--support-dock-height,0px\)/);
  assert.match(supportCss,/@media\(max-width:480px\)/);
  // Avoid reintroducing the Android and desktop extra blank space.
  assert.doesNotMatch(supportCss,/body:has\(\.gx-support\)\s*\{\s*padding-bottom/);
  assert.match(supportCss,/@media print\s*\{\.gx-support \{display:none\}\}/);
});
