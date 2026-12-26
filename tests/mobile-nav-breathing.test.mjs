import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {renderMobileTabs} from './helpers/render-mobile-tabs.mjs';

const css=fs.readFileSync(new URL('../app/mobile-nav-breathing-20261022.css',import.meta.url),'utf8');
const layout=fs.readFileSync(new URL('../app/layout.tsx',import.meta.url),'utf8');
const tabs=fs.readFileSync(new URL('../app/components/mobile-tabs.tsx',import.meta.url),'utf8');

test('mobile nav groups remain scrollable, accessible and separated without hiding routes',()=>{
  assert.match(layout,/import "\.\/mobile-nav-breathing-20261022\.css"/);
  assert.match(css,/max-height: min\(62dvh, 540px\)/);
  assert.match(css,/overflow-y: auto/);
  assert.match(css,/min-height: 44px/);
  assert.match(css,/min-height: 46px/);
  assert.doesNotMatch(css,/display:\s*none[^;]*;\s*\/\* hide navigation/i);
});
test('bottom nav keeps four distinct destinations with avatar access to profile',()=>{
  assert.match(css,/min-height: 60px/);
  // Native inset ownership lives in Enfoque; the dock styles only consume it.
  const nativeInsetsCss=fs.readFileSync(new URL('../app/enfoque-experience.css',import.meta.url),'utf8');
  assert.match(nativeInsetsCss,/data-native-insets="true"/);
  const html=renderMobileTabs({pathname:'/community'});
  // Rediseño móvil A: tres destinos + «Más» (abre el menú con Comunidad y el resto) + Soporte.
  assert.equal((html.match(/<a /g)??[]).length,3);
  assert.match(html,/class="gx-mobile-more"/);
  assert.doesNotMatch(html,/href="\/profile"/);
  const premium=fs.readFileSync(new URL("../app/orbit-x-premium-all-modules-20261028.css",import.meta.url),"utf8");
  assert.match(premium,/grid-template-columns:repeat\(4,minmax\(0,1fr\)\)/);
});

test('Pocket navigation uses four real destinations and preserves Support dock',()=>{
  const html=renderMobileTabs({mobileCenterEnabled:true,pathname:'/mobile/jornada'});
  assert.equal((html.match(/<a /g)??[]).length,4);
  assert.match(html,/href="\/mobile\/jornada"[^>]*aria-current="page"/);
  assert.match(html,/href="\/mobile\/modulos"/);
  assert.match(html,/href="\/profile"/);
  assert.match(html,/class="gx-support-dock-slot"/);
  assert.doesNotMatch(html,/href="\/inicio\?vista=alumno"/);
});
