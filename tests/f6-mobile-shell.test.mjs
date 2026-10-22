import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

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
test('four large-tap bottom tabs preserve full accessible names and use short visual label',()=>{
  assert.match(tabs,/const paths=\["\/inicio\?vista=alumno","\/practicar","\/pasaporte","\/profile"\]/);
  assert.match(tabs,/aria-label=\{words\[i\]\}/);
  assert.match(tabs,/i===2\?shortPassport:words\[i\]/);
  assert.match(css,/grid-template-columns:repeat\(4,minmax\(0,1fr\)\)/);
  assert.match(css,/min-height:57px/);
  assert.match(css,/data-native-insets="true"/);
});
