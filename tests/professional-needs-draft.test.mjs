import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const a=JSON.parse(fs.readFileSync('docs/curriculum-drafts/2026-10/professional-needs-20261011.json','utf8'));
test('seven independent role-specific module drafts contain unique actionable branching',()=>{
 assert.equal(a.modules.length,7);
 assert.equal(new Set(a.modules.map(m=>m.id)).size,7);
 assert.ok(a.modules.every(m=>m.learningUnits.length===6&&m.case.phases.length===3&&m.release.public===false));
 const choices=a.modules.flatMap(m=>m.case.phases.flatMap(p=>p.choices));
 assert.equal(choices.length,63);
 assert.equal(new Set(choices.map(o=>o.action)).size,63);
 assert.equal(new Set(choices.map(o=>o.branchConstraint)).size,63);
});
test('HR Tech extends industry product with nine domain-specific cases; no real brand',()=>{
 assert.equal(a.hrTech.cases.length,9);
 assert.ok(a.hrTech.cases.every(c=>c.fictional&&c.threeWay.length===3));
 assert.ok(!JSON.stringify(a).includes('Factorial HR'));
});
test('diagnostic design is voluntary, separate from Career Guidance and no progression shortcut',()=>{
 const d=a.diagnostic;
 assert.equal(d.questions.length,10);
 assert.equal(d.followupDay90.length,10);
 assert.equal(d.projection.doesNotUnlockLevels,true);
 assert.equal(d.productionPersistence,false);
 assert.ok(d.questions.every(q=>d.followupDay90.every(f=>f.id!==q.id)));
 assert.ok(d.publicPreview.includes('posterior'));
 assert.equal(new Set(d.questions.flatMap(q=>q.choices.map(c=>c.action))).size,30);
 assert.equal(new Set(d.questions.flatMap(q=>q.choices.map(c=>c.followOn))).size,30);
 assert.equal(new Set(d.followupDay90.map(f=>f.prompt)).size,10);
 assert.ok(d.questions.every(q=>q.choices.every(c=>c.scoring.includes('no aporta puntos'))));
 assert.equal(d.projection.doesNotUnlockLevels,true);

});
test('owner-only reviewer and explicit unpublished localization scope',()=>{
 const c=fs.readFileSync('app/admin/curriculum/drafts/professional-needs-20261011/page.tsx','utf8');
 const p=fs.readFileSync('scripts/localization-flag-policy.mjs','utf8');
 assert.match(c,/requireOwner\(user.id\)/);
 assert.match(c,/robots:\{index:false/);
 assert.match(p,/app\/admin\/curriculum\/drafts\/professional-needs-20261011\/page.tsx/);
});
