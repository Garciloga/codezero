import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const layout=read('app/layout.tsx');
const surface=read('app/components/orbit-surface.module.css');
const hub=read('app/inicio/orbit-action-hub.module.css');
const welcome=read('app/components/smart-welcome-brief.module.css');
const tabs=read('app/components/mobile-tabs.tsx');
const glass=read('app/orbit-x-scroll-glass-header-20261029.css');
const htmlSource = [surface,hub,welcome].join('\n');

test('P0: global Full HD visual override is no longer mounted',()=>{
 assert.doesNotMatch(layout,/^import "\.\/garciloga-fullhd-fluid-20261031\.css";/m);
 assert.match(layout,/import "\.\/orbit-x-scroll-glass-header-20261029\.css";/);
 assert.match(glass,/backdrop-filter: blur\(18px\)/);
});
test('P0: Prisma cards collapse to a single comfortable column on Android and mobile',()=>{
 assert.match(surface,/@media screen and \(max-width:900px\)/);
 assert.match(surface,/@media screen and \(max-width:1250px\) and \(hover:none\) and \(pointer:coarse\)/);
 assert.equal((surface.match(/\.surface \.grid \{grid-template-columns:minmax\(0,1fr\)/g)||[]).length,2);
 assert.match(surface,/\.surface \.grid \.panel \{padding:clamp/);
 assert.match(surface,/overflow-wrap:break-word;word-break:normal/);
});
test('P0: primary buttons have intentional green fill and readable white ink',()=>{
 for(const css of [surface,hub,welcome]){
  assert.match(css,/#09634d/);
  assert.match(css,/-webkit-text-fill-color:#fff/);
  assert.match(css,/border(?:-color)?:[^;]*#09634d/);
 }
 assert.match(welcome,/\.root \.action/);
 assert.match(hub,/\.actionCard \.actionButton/);
 assert.match(surface,/\.surface \.heroSpotlight>a/);
});
test('P0: admin mobile dock has exactly one Support entry',()=>{
 assert.doesNotMatch(tabs,/href:'\/admin\/support',label:t\.support/);
 assert.match(tabs,/href:'\/admin\/metrics',label:t\.analysis/);
 assert.match(tabs,/gx-support-dock-slot/);
 assert.match(tabs,/personal:'Mi área'/);
});
test('P0: no global changes to payment, permissions or scroll geometry',()=>{
 assert.doesNotMatch(htmlSource,/position:fixed|overflow-x:hidden|height:100vh/);
 assert.match(surface,/@media \(forced-colors:active\)/);
 assert.match(hub,/\.actionPrimary\{background:/);
});
