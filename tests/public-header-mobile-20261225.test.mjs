import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const chrome = read('app/design-system/public-chrome.css');
const home = read('app/(public)/home-mercury.css');
const header = read('app/components/public-header.tsx');

test('el encabezado móvil usa una sola fila: logo, idioma y menú', () => {
  assert.match(chrome, /@media \(max-width: 767px\) \{[\s\S]*?grid-template-areas: "brand locale menu" !important;\s*grid-template-columns: minmax\(0, 1fr\) 64px 44px !important;/);
  assert.match(chrome, /grid-template-areas: "brand auth locale menu" !important;/);
});
test('la portada no vuelve a definir el orden de columnas del encabezado en celular', () => {
  const phones = home.slice(home.lastIndexOf('@media (max-width: 767px)'));
  assert.doesNotMatch(phones, /public-header-inner|language-selector|public-mobile-menu/);
  assert.match(phones, /\.gm-hero h1 \{ font-size: clamp\(30px, 9\.6vw, 44px\)/);
});
test('entrar y registrarse siguen disponibles en el menú móvil', () => {
  const menu = header.slice(header.indexOf('Navegación pública móvil'));
  assert.match(menu, /href="\/login">Entrar/);
  assert.match(menu, /href="\/login\?modo=registro">Empezar gratis/);
});
