import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const files=['app/visual-2-2-enterprise-wide.css','app/visual-2-2-public-experience.css','app/visual-2-2-mobile-parity.css'];
const css=files.map(read),vision=css.map(s=>s.split('Garciloga Vision 3.0')[1]);
test('Vision 3.0 extends current stylesheets without a fourth global import',()=>{
 const layout=read('app/layout.tsx'),pkg=JSON.parse(read('package.json'));
 for(const p of files)assert.ok(layout.includes("import './"+p.slice(4)+"';"),p);
 assert.doesNotMatch(layout,/import ['"].*vision-3.*\.css/);
 assert.ok(pkg.scripts.prebuild.includes('garciloga-vision-3-foundation.test.mjs'));
 assert.ok(pkg.scripts['test:visual'].includes('garciloga-vision-3-foundation.test.mjs'));
});
test('Accessible theme-derived visual foundation preserves business state',()=>{
 for(const t of ['--user-accent','--user-text','--user-surface']){
  assert.ok(vision[0].includes(t));assert.ok(vision[1].includes(t));
 }
 for(const t of ['--g3-frame','--g3-hover','.gx-dashboard-widget','.vivo-table-scroll'])
  assert.ok(vision[0].includes(t));
 assert.doesNotMatch(vision[0],/\.competency-cell|\.prisma-node|\.decision-node|\.brand-logo|\.brand-mark/);
 assert.doesNotMatch(vision[1],/\.brand-logo|\.brand-mark|\.public-hero/);
 assert.match(vision[0],/\[aria-invalid="true"\]/);
 assert.match(vision[0],/:focus-visible/);
});
test('Balanced CSS, accessibility fallbacks, no dangerous structural overrides',()=>{
 for(let i=0;i<3;i++){
  assert.equal((css[i].match(/\{/g)||[]).length,(css[i].match(/\}/g)||[]).length,files[i]);
  assert.ok(vision[i]);
  assert.doesNotMatch(vision[i],/!important|@import|url\(|overflow-x:\s*(hidden|clip)|pointer-events:\s*none|display:\s*none|transform:\s*scale\(/);
  assert.match(vision[i],/@media \(forced-colors:active\)/);
  assert.match(vision[i],/@media \(prefers-reduced-motion:reduce\)/);
 }
 assert.match(vision[2],/max-width:600px/);
 assert.match(vision[2],/font-size:16px/);
 assert.match(vision[2],/min-height:48px/);
 assert.match(vision[2],/overflow-x:auto/);
 assert.doesNotMatch(vision[2],/\.vivo-mobile-navigation|\.vivo-mobile-tabs|\.garciloga-mobile-tabs/);
});
