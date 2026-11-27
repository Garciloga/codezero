// Sitio público a lo ancho: en pantallas grandes la barra, el contenido y el pie comparten un ancho fluido.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const css = readFileSync('app/(public)/public-wide.css', 'utf8');
const layout = readFileSync('app/(public)/layout.tsx', 'utf8');
test('el sitio público carga la hoja de ancho completo', () => {
  assert.match(layout, /import "\.\/public-wide\.css";/);
});
test('solo cambia en pantallas de 1280 px o más, hasta 1680 px, sin !important', () => {
  assert.match(css, /@media \(min-width: 1280px\)/);
  assert.match(css, /min\(1680px, calc\(100vw - 2 \* var\(--public-gutter\)\)\)/);
  for (const selector of ['main.wrap', '.public-header-inner', '.public-footer-inner', '.public-footer-base']) assert.ok(css.includes(selector), selector);
  assert.equal(css.includes('!important'), false);
});
