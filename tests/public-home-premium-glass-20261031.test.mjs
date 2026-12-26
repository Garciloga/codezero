import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=(path)=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const page=read('app/(public)/page.tsx');
const landing=read('app/components/public-mobile-landing.tsx');
const css=read('app/(public)/orbit-x-mobile-home.css');
// launch.css was replaced by the design-system home layout (home.css + tokens.css).
const home=read('app/(public)/home.css')+read('app/design-system/public-components.css');
const header=read('app/components/public-header.tsx');

test('the public root / is styled, not the private /inicio dashboard',()=>{
 // 2026-11-26 redesign: the public root renders .gm-home and keeps the compact mobile header stylesheet.
 assert.match(page,/className="gm-home public-home"/);
 assert.match(page,/import '\.\/orbit-x-mobile-home\.css'/);
 assert.match(landing,/g26-mobile-glass-journey/);
 assert.match(css,/PUBLIC ROOT · Premium Glass/);
 assert.match(page,/import '\.\/home\.css'/);
 assert.doesNotMatch(page,/data-premium-glass="inicio"/);
});
test('the mobile hero has actual capability copy with no invented metrics',()=>{
 for(const term of ['Aprende','Decide','Evoluciona','consecuencias simuladas','g26-mobile-glass-journey']){
  assert.ok(landing.includes(term),term);
 }
 assert.match(landing,/counts\?\.levels/);
 assert.match(landing,/counts\?\.lessons/);
 assert.match(landing,/El progreso real se muestra al iniciar sesión/);
 assert.doesNotMatch(landing,/72%|87%|78%|Math\.random\(/);
});
test('the public mobile menu stays accessible and no longer fills the viewport',()=>{
 assert.match(header,/<details ref=\{mobileMenu\}/);
 assert.match(header,/closeMenu\(\)/);
 assert.match(css,/\.public-mobile-menu\[open\]>.public-nav/);
 assert.match(css,/grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/);
 assert.match(css,/max-height:min\(62dvh,500px\)/);
 assert.match(css,/min-height:48px/);
 assert.match(css,/max-width:calc\(100vw - 24px\)/);
 assert.match(css,/overflow-y:auto/);
 assert.match(css,/backdrop-filter:blur\(18px\)/);
 for(const name of ['Inicio','Overview','Soluciones','Productos','Garciloga Talent','Posiciones','Planes','Contacto'])assert.ok(header.includes(name),name);
 const footer=readFileSync(new URL('../app/components/public-footer.tsx',import.meta.url),'utf8');
 for(const name of ['Sobre Garciloga','Cómo funciona','Programas','La ruta','Para empresas','Rutas profesionales','Precios','Descargas','En evolución']){
  assert.ok(footer.includes(name),name);
 }
});
test('glass effects remain legible for Android touch, both themes, high contrast and motion',()=>{
 assert.match(css,/--g26-glass:color-mix/);
 assert.match(css,/color:var\(--g26-ink\)/);
 assert.match(css,/color:#f6fff9/);
 assert.match(css,/safe-area-inset-bottom/);
 assert.match(css,/data-appearance="dark"/);
 assert.match(css,/prefers-reduced-motion:reduce/);
 assert.match(css,/prefers-contrast:more/);
 assert.match(css,/forced-colors:active/);
 assert.match(home,/prefers-reduced-motion/);
 assert.match(home,/backdrop-filter: none/);
});

test('Android journey labels fit in three glass cards without clipping on narrow or enlarged-text screens',()=>{
 assert.match(css,/Android public glass: responsive text-fit polish/);
 assert.match(css,/\.g26-mobile-journey-steps>span\{\s*min-width:0;padding-inline:2px/);
 assert.match(css,/font-size:clamp\(\.64rem,2\.9vw,\.74rem\)/);
 assert.match(css,/overflow-wrap:anywhere/);
 assert.match(css,/@media screen and \(max-width:359px\)/);
 assert.match(css,/\.g26-mobile-glass-journey>p,/);
 assert.match(css,/\.g26-mobile-action\{\s*min-width:0;max-width:100%;white-space:normal/);
 assert.match(css,/backdrop-filter:blur\(14px\) saturate\(125%\)/);
});
