import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (path) => fs.readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const layer = read('app/garciloga-pulido-20261021.css');
const declared = layer.replace(/\/\*[\s\S]*?\*\//g, '');

// Public marketing sheets (#160–#162) come after but only style public pages; among app-wide layers, polish stays last.
const PUBLIC_ONLY = /^public-[a-z-]+-\d{8}\.css$/;
test('the polish layer is the last app-wide sheet globals.css imports', () => {
  const imports = [...read('app/globals.css').matchAll(/@import "\.\/([^"]+)";/g)].map((m) => m[1]);
  assert.equal(imports.filter((f) => !PUBLIC_ONLY.test(f)).at(-1), 'garciloga-pulido-20261021.css');
  for (const f of imports.slice(imports.indexOf('garciloga-pulido-20261021.css') + 1)) {
    assert.match(f, PUBLIC_ONLY, f + ' after the polish layer must be a public-only sheet');
    const rules = read('app/' + f).replace(/\/\*[\s\S]*?\*\//g, '').match(/^[^{}@]+(?=\{)/gm) ?? [];
    for (const r of rules.filter((x) => x.trim().startsWith('html'))) assert.match(r, /\.(public|editorial|company-public)/, f + ': ' + r.trim().slice(0, 80));
  }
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
  assert.match(read('app/(public)/layout.tsx'), /<PublicFooter\/>/);
  assert.match(footer, /<BrandLogo\/>/);
  assert.match(footer, /LocalizedContent/);
  for (const href of ['/news', '/help', '/about', '/programas', '/roadmap', '/terms', '/privacy', '/refunds', '/contact']) assert.ok(footer.includes(`"${href}"`), href);
  for (const locale of ['en', 'pt', 'fr']) {
    const dictionary = JSON.parse(read(`lib/localization/${locale}-server.json`));
    for (const key of ['Explora', 'Ayuda', 'Legal', 'Aprender · Aplicar · Crecer', 'Novedades']) assert.ok(dictionary[key], `${locale}: ${key}`);
  }
});
