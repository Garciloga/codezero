import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (path) => fs.readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const layer = read('app/garciloga-pulido-20261021.css');
const declared = layer.replace(/\/\*[\s\S]*?\*\//g, '');

// The later P0 experience layer is opt-in to authenticated surfaces.
const PUBLIC_ONLY = /^public-[a-z-]+-\d{8}\.css$/;
const EXPERIENCE_LAYER = 'garciloga-experience-p0.css';
test('brand polish precedes public styles and the opt-in P0 experience layer', () => {
  const imports = [...read('app/globals.css').matchAll(/@import "\.\/([^"]+)";/g)].map(m=>m[1]);
  const polish=imports.indexOf('garciloga-pulido-20261021.css');
  const experience=imports.indexOf(EXPERIENCE_LAYER);
  assert.ok(polish>imports.indexOf('tactile-system-20261011.css'));
  assert.equal(experience,imports.length-1,'P0 experience remains last');
  assert.ok(polish<experience,'approved brand polish remains loaded');
  for(const f of imports.slice(polish+1,experience)){
    assert.match(f,PUBLIC_ONLY,'only public-only layers can sit between brand polish and opt-in experience');
    const rules=read('app/'+f).replace(/\/\*[\s\S]*?\*\//g,'').match(/^[^{}@]+(?=\{)/gm)??[];
    for(const r of rules.filter(x=>x.trim().startsWith('html')))assert.match(r,/\.(public|editorial|company-public)/,f+': '+r.trim().slice(0,80));
  }
  const experienceCss=read('app/'+EXPERIENCE_LAYER);
  assert.match(experienceCss,/:where\(\.gx-home,\.detroid-player,\.mobile-lab-page\)/);
  assert.match(experienceCss,/\.gx-home \.gx-function-card/);
  assert.match(experienceCss,/\.detroid-player/);
  assert.match(experienceCss,/\.mobile-lab-page/);
  assert.doesNotMatch(experienceCss,/(?:^|\n)\s*(?:html|body|:root)\s*\{/,'P0 must not redefine app-wide roots');
});

test('only transform and box-shadow animate, and reveals never start transparent', () => {
  for (const [, value] of declared.matchAll(/transition:\s*([^;]+);/g)) {
    for (const part of value.split(',')) assert.match(part.trim(), /^(transform|box-shadow)\b/, 'unexpected transition: ' + part.trim());
  }
  assert.doesNotMatch(declared, /@keyframes[^{]+\{[^}]*\bopacity\b/);
  assert.doesNotMatch(declared, /animation:[^;]*\b(forwards|both)\b/);
  assert.match(layer, /@media \(prefers-reduced-motion: no-preference\)/);
  assert.match(layer, /forced-colors: active/);
  assert.match(layer, /@media print/);
  // White text on the slate sidebar does not move on hover.
  assert.doesNotMatch(declared, /\.vivo-sidebar nav a[^{,]*:hover[^{]*\{[^}]*transform/);
});

test('colours derive from Vivo tokens; the only literals are light, shade and the approved logo colours', () => {
  const hex = [...declared.replace(/url\("data:[^"]+"\)/g, '').matchAll(/#[0-9a-fA-F]{3,8}\b/g)].map((m) => m[0].toLowerCase());
  assert.deepEqual([...new Set(hex)].sort(), ['#000', '#09634d', '#fff']);
});

test('the approved isotype is used for the mark, the app icons and the hero watermark', () => {
  // Proposal F superseded the circular mark on 24 October; compare the canonical
  // approved vector with each current surface instead of requiring the retired G.
  const paths = [...read('public/brand-g.svg').matchAll(/<path [^>]*d="([^"]+)"\/>/g)].map(m => m[1]);
  assert.equal(paths.length, 2);
  for (const path of paths) {
    assert.ok(read('app/components/brand-mark.tsx').includes(path));
    assert.ok(read('app/icon.svg').includes(path));
  }
  assert.match(read('app/components/brand-logo.tsx'), /<BrandGlyph\/>/);
  assert.match(read('app/garciloga-proposal-f-brand.css'), /url\("\/brand-g\.svg"\)/);
  for (const icon of ['app/apple-icon.png', 'public/icon-192.png', 'public/icon-512.png', 'public/icon-maskable-512.png']) assert.ok(fs.statSync(new URL('../' + icon, import.meta.url)).size > 0, icon);
  const manifest = read('app/manifest.ts');
  assert.match(manifest, /purpose: "maskable"/);
  assert.match(read('app/layout.tsx'), /themeColor/);
});

test('the public footer carries the logotype and every legal and contact link, translated', () => {
  const footer = read('app/components/public-footer.tsx');
  assert.match(read('app/(public)/layout.tsx'), /footer=\{<PublicFooter \/>\}/);
  assert.match(footer, /<BrandLogo\/>/);
  assert.match(footer, /LocalizedContent/);
  for (const href of ['/news', '/help', '/about', '/programas', '/roadmap', '/terms', '/privacy', '/refunds', '/contact']) assert.ok(footer.includes(`"${href}"`), href);
  for (const locale of ['en', 'pt', 'fr']) {
    const dictionary = JSON.parse(read(`lib/localization/${locale}-server.json`));
    for (const key of ['Explora', 'Ayuda', 'Legal', 'Aprender · Aplicar · Crecer', 'Novedades']) assert.ok(dictionary[key], `${locale}: ${key}`);
  }
});
