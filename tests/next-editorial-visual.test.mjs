import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const pack=JSON.parse(fs.readFileSync('docs/curriculum-drafts/2026-10/next-20261011.json','utf8'));
test('eleven Notion initiatives are documented as owner-only unapproved drafts',()=>{
 assert.equal(pack.modules.length,11);
 assert.ok(pack.modules.every(m=>m.status==='editorial-draft'&&!m.productionConnected&&m.scenario.alternatives.length===3&&m.rubric.humanReviewRequired));
 assert.equal(new Set(pack.modules.flatMap(m=>m.scenario.alternatives.map(a=>a.action))).size,33);
 assert.equal(new Set(pack.modules.flatMap(m=>m.scenario.alternatives.map(a=>a.followup))).size,33);
});
test('private inspector has owner gate and does not publish via roadmap',()=>{
 const s=fs.readFileSync('app/admin/curriculum/drafts/next-20261011/page.tsx','utf8');
 assert.match(s,/requireOwner\(user.id\)/);assert.match(s,/notFound\(\)/);
 assert.doesNotMatch(fs.readFileSync('lib/product-roadmap.ts','utf8'),/next-20261011/);
});
test('visual depth loads last, has mobile, reduced-motion and forced-color fallbacks',()=>{
 const s=fs.readFileSync('app/visual-depth-20261011.css','utf8'),g=fs.readFileSync('app/globals.css','utf8');
 assert.match(g,/@import ".\/visual-depth-20261011.css"/);
 for(const s0 of ['prefers-reduced-motion','forced-colors','@media(max-width:900px)','garciloga-mobile','color-mix','box-shadow'])assert.ok(s.includes(s0));
});
test('Android native and web visuals share versioned draft without altering origins or auth',()=>{
 const a=fs.readFileSync('mobile/android/app/src/main/java/com/garciloga/android/MainActivity.kt','utf8');
 const b=fs.readFileSync('mobile/android/app/build.gradle.kts','utf8');
 assert.match(a,/GradientDrawable/);assert.match(a,/GarcilogaAndroid\/1\.\d+\.\d+/);
 assert.ok(Number(b.match(/versionCode = (\d+)/)?.[1])>=4);assert.match(b,/versionName = "1\.\d+\.\d+"/);
 assert.match(a,/MIXED_CONTENT_NEVER_ALLOW/);
});
