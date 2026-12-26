import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {renderMobileTabs} from './helpers/render-mobile-tabs.mjs';

const read=(path)=>fs.readFileSync(new URL(path,import.meta.url),'utf8');
const shell=read('../app/components/vivo-shell.tsx');
const bell=read('../app/components/notification-bell.tsx');
const locale=read('../app/components/localization/language-selector.tsx');
const tabs=read('../app/components/mobile-tabs.tsx');
const css=read('../app/f6-mobile-shell-20261022.css');
const layout=read('../app/layout.tsx');
test('F6 mobile header is a compact row with a bounded menu, preserving access to all groups',()=>{
  assert.match(layout,/import "\.\/f6-mobile-shell-20261022\.css"/);
  assert.match(shell,/className="vivo-mobile-header-actions"/);
  assert.match(shell,/className="vivo-mobile-menu-short">Menú/);
  assert.match(shell,/groups\.map\(\(g\)/);
  assert.match(css,/grid-template-columns:minmax\(0,1fr\) auto auto/);
  assert.match(css,/position:absolute;[\s\S]*?max-height:min\(68dvh,580px\)/);
});
test('notices on small screens open their full page, not a huge floating popover',()=>{
  assert.match(bell,/className="notification-mobile-link" href="\/notifications"/);
  assert.match(bell,/className="card notification-popover"/);
  assert.match(css,/\.vivo-mobile-header-actions \.notification-bell \{ display:none; \}/);
  assert.match(css,/\.vivo-content > \.vivo-toolbar \{\s*display:none/);
});
test('language stays available in the disclosure menu with a distinct form control id',()=>{
  assert.match(shell,/<LanguageSelector id="codezero-language-mobile"\/>/);
  assert.match(locale,/htmlFor=\{id\}/);
  assert.match(locale,/id=\{id\}/);
});
test('five bottom slots (four tabs + docked Support) preserve accessible names, disabled-module fallbacks and native insets',()=>{
  const html=renderMobileTabs();
  // Orbit X (#297/#305): four navigation links; the fifth slot is owned by the docked SupportLauncher.
  // Rediseño móvil A: tres enlaces + botón «Más»; el último lugar sigue siendo del SupportLauncher.
  assert.equal((html.match(/<a /g)??[]).length,3);
  assert.match(html,/class="gx-mobile-more"/);
  assert.match(html,/class="gx-support-dock-slot"/);
  for(const path of ['/inicio?vista=alumno','/practicar','/pasaporte'])assert.ok(html.includes('href="'+path+'"'));
  for(const label of ['Inicio','Aprender','Mi ruta'])assert.ok(html.includes('aria-label="'+label+'"'));
  const override=read('../app/inicio-legibility-20261024.css');
  assert.match(override,/grid-template-columns:repeat\(5,minmax\(0,1fr\)\)/);
  assert.ok(layout.indexOf('inicio-legibility-20261024.css')>layout.indexOf('f6-mobile-shell-20261022.css'));
  // Touch targets stay ≥44px; insets come from env() for every Android client (#297).
  assert.match(css,/\.garciloga-mobile-tabs a \{[^}]*min-height:60px/);
  assert.match(css,/padding-bottom:calc\(5px \+ env\(safe-area-inset-bottom,0px\)\)/);
  assert.doesNotMatch(css,/data-native-insets="true"/);
});
