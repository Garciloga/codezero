import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const m=read('app/visual-2-2-mobile-parity.css');
const shell=read('app/f6-mobile-shell-20261022.css');
const h=read('app/inicio/orbit-action-hub.module.css');
const a=read('app/admin/vision3-admin.module.css');
const nav=read('app/components/mobile-tabs.tsx');
const viewport=read('app/mobile-viewport.css');
const layout=read('app/layout.tsx');
const android=read('mobile/android/app/build.gradle.kts');
const cut=s=>s.slice(s.lastIndexOf('Garciloga Vision 3.0 · Mobile refinement'));
test('five-slot, role-based mobile navigation remains intact',()=>{
 assert.match(nav,/workspace==='platform'&&platformTabAllowed/);
 assert.match(nav,/workspace==='company'&&companyTabAllowed&&orgId/);
 assert.match(nav,/workspace==='team'&&showTeams&&orgId/);
 assert.match(nav,/className="gx-support-dock-slot"/);
 assert.match(shell,/grid-template-columns:repeat\(5,minmax\(0,1fr\)\)/);
 assert.match(cut(m),/min-height:54px/);
 assert.doesNotMatch(cut(m),/display:\s*none|pointer-events:\s*none|position:\s*fixed|overflow-x:\s*hidden/);
});
test('safe areas, OS keyboard and existing Android version are not changed',()=>{
 assert.match(viewport,/data-mobile-keyboard="true"/);
 assert.match(viewport,/safe-area-inset-bottom/);
 assert.match(layout,/\.\/mobile-viewport\.css/);
 assert.match(layout,/\.\/visual-2-2-mobile-parity\.css/);
 assert.match(android,/versionName = "1\.3\.3"/);
 assert.doesNotMatch(cut(m),/safe-area-inset-bottom|data-mobile-keyboard/);
});
test('narrow phone personal and admin dashboards use legible columns',()=>{
 assert.match(cut(h),/max-width:420px/);
 assert.match(cut(h),/\.premiumStats/);
 assert.match(cut(h),/\.premiumQuick/);
 assert.match(cut(h),/grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/);
 assert.match(cut(a),/max-width:420px/);
 assert.match(cut(a),/grid-template-columns:minmax\(0,1fr\)/);
 assert.match(cut(a),/overflow-wrap:anywhere/);
});
test('styles balanced, accessible; build and visual tests registered',()=>{
 for(const [name,s] of [['mobile',m],['home',h],['admin',a]]){
  assert.equal((s.match(/\{/g)||[]).length,(s.match(/\}/g)||[]).length,name);
  assert.doesNotMatch(cut(s),/!important|@import|url\(|display:\s*none|transform:\s*scale\(/);
 }
 assert.match(cut(m),/prefers-reduced-motion:reduce/);
 assert.match(cut(m),/forced-colors:active/);
 const pkg=JSON.parse(read('package.json'));
 for(const key of ['prebuild','test:visual'])assert.ok(pkg.scripts[key].includes('garciloga-vision3-mobile-refinement.test.mjs'));
 assert.ok(pkg.scripts['qa:vision3:mobile'].includes('playwright.vision3-mobile.config.mjs'));
});
