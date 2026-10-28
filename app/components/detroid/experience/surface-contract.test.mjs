import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const source=readFileSync(new URL('./experience-surface.tsx', import.meta.url),'utf8');

test('protected composition is explicitly server-only, never a browser boundary',()=>{
  assert.match(source,/^import 'server-only';/);
  assert.doesNotMatch(source,/^['"]use client['"];?/m);
});
test('authorization presentation gate executes before first JSX payload',()=>{
  const boundary=source.indexOf('const safe = gateExperienceViews(lease, views)');
  assert.ok(boundary>0);
  assert.ok(source.indexOf('return <section')>boundary);
  assert.ok(source.indexOf('return <div')>boundary);
});
test('denied and loading views exit before any child data component can receive props',()=>{
  assert.match(source,/if\(lease.kind!=='ready'\)\{/);
  assert.match(source,/role=\{lease.kind==='denied'\?'alert':'status'\}/);
});
test('the tree is mounted exclusively with gated, ready personal attempt data',()=>{
  assert.match(source,/publicExperience\.kind==='ready'&&\s*<DetroidDecisionTree/);
  assert.match(source,/journey=\{publicExperience\.journey\}/);
});
test('comparison needs a selected pair and exact protected read',()=>{
  assert.match(source,/lease\.scope\.comparisonPair&&publicComparison\.kind!=='empty'/);
  assert.match(source,/view=\{publicComparison\}/);
});
test('corporate view uses only gated aggregate and cannot mount personal decision tree',()=>{
  const corporateStart=source.indexOf('return <div className={styles.root} lang={locale}>',source.indexOf('if(lease.scope.kind'));
  const lastStart=source.lastIndexOf('return <div className={styles.root} lang={locale}>');
  assert.ok(lastStart>corporateStart);
  const segment=source.slice(lastStart);
  assert.match(segment,/<DetroidEnterpriseDashboard/);
  assert.match(segment,/view=\{publicEnterprise\}/);
  assert.doesNotMatch(segment,/view=\{safe\.enterprise\}/);
  assert.doesNotMatch(segment,/<DetroidDecisionTree|<SavedAttemptComparison|<DetroidExperienceCenter/);
});
test('existing center, comparison, competencies and enterprise readers are reused',()=>{
  for(const component of ['DetroidExperienceCenter','SavedAttemptComparison','DetroidCompetencyPanel','DetroidEnterpriseDashboard']){
    assert.match(source,new RegExp('<'+component));
  }
});
test('no client-side data fetching, storage, or router mutation is introduced',()=>{
  assert.doesNotMatch(source,/\bfetch\s*\(|\blocalStorage\b|\bsessionStorage\b|\bsupabase\b|\brouter\.push\s*\(/i);
});
