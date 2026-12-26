import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const get=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const css=get('app/android-header-shell-rescue-20261030.css');
const layout=get('app/layout.tsx');
const shell=get('app/components/vivo-shell.tsx');
const support=get('app/components/support-launcher.tsx');
const header=get('app/components/public-header.tsx');

test('public mobile landing owns a single-row header even if pathname does not set the orbit marker',()=>{
  assert.match(layout,/import "\.\/android-header-shell-rescue-20261030\.css"/);
  assert.match(css,/\.public-site:has\(\.g26-mobile-home\) \.public-header-inner/);
  assert.match(css,/grid-template-areas:"brand locale menu"!important/);
  assert.match(css,/grid-template-rows:54px!important/);
  assert.match(css,/>\.public-auth,[\s\S]*?>\.public-desktop-nav\{/);
  assert.match(css,/display:none!important/);
  assert.match(css,/\.public-mobile-menu>summary::before/);
  assert.match(header,/className="public-mobile-menu(?: [^"]+)?"/);
});

test('touch-only Chrome desktop-site viewport receives compact shell while desktop mouse remains unchanged',()=>{
  assert.match(css,/@media screen and \(min-width:901px\) and \(max-width:1250px\) and \(pointer:coarse\) and \(hover:none\)/);
  assert.match(css,/\.vivo-shell>\.vivo-sidebar\{/);
  assert.match(css,/\.vivo-shell \.garciloga-mobile-tabs\{/);
  assert.match(css,/\.vivo-mobile-navigation:not\(\[open\]\)>nav/);
  assert.match(shell,/const MOBILE_SHELL_QUERY = MOBILE_OPERATIONAL_QUERY;/);
  assert.match(get('lib/mobile-operational-navigation.ts'),/export const MOBILE_OPERATIONAL_QUERY = "\(max-width:900px\), \(\(pointer:coarse\)/);
  assert.equal((shell.match(/matchMedia\(MOBILE_SHELL_QUERY\)/g)||[]).length,4);
  assert.match(support,/const TOUCH_MOBILE_QUERY = '\(max-width:900px\), \(\(pointer:coarse\)/);
  assert.equal((support.match(/matchMedia\(TOUCH_MOBILE_QUERY\)/g)||[]).length,3);
});
