import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const surface=read('app/components/orbit-surface.module.css');
const hub=read('app/inicio/orbit-action-hub.module.css');
const signout=read('app/components/signout-button.module.css');
const wizard=read('app/components/orbit-welcome-wizard.module.css');
const shell=read('app/android-header-shell-rescue-20261030.css');
const touch='@media screen and (min-width:901px) and (max-width:1250px) and (pointer:coarse) and (hover:none)';

test('Chrome Android desktop-site mode uses the same touch breakpoint for shell and all private home surfaces',()=>{
 for(const css of [surface,hub,signout,wizard,shell])assert.ok(css.includes(touch),'missing touch breakpoint');
 assert.match(surface,/\.heroDesktop\{\s*display:grid;grid-template-columns:minmax\(0,1fr\)/);
 assert.match(surface,/\.heroSpotlight\{[\s\S]*?grid-template-columns:minmax\(0,1fr\) auto/);
 assert.match(surface,/\.heroSpotlight>a\{grid-column:1\/-1;grid-row:4;min-height:46px/);
});

test('main actions and progress cards stay readable, with two cards per row or one full-width',()=>{
 assert.match(hub,/\.actionHub\{display:grid;grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/);
 assert.match(hub,/\.actionPrimary\{grid-column:1\/-1;grid-row:auto\}/);
 assert.match(hub,/\.midGrid,\.bottomGrid\{display:grid;grid-template-columns:minmax\(0,1fr\)/);
 assert.match(hub,/\.shortcutGrid\{grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/);
 assert.match(hub,/\.actionDescription\{font-size:\.95rem;line-height:1\.5\}/);
});

test('mobile-only signout is retained inside account menu and full-width desktop logout is removed',()=>{
 assert.match(signout,/\.desktop\{display:none!important\}/);
 assert.match(signout,/\.mobile\{display:block!important\}/);
 assert.match(wizard,/\.wizard\{padding:19px 17px;border-radius:18px\}/);
});
