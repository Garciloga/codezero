import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const source=readFileSync(new URL('./experience-surface.tsx',import.meta.url),'utf8');

test('metric labels are projected only after the authorized lease is applied',()=>{
 const gate=source.indexOf('gateExperienceViews(lease, views)');
 const allowed=source.indexOf('publicMetricNames(publicComparison.comparison.metrics,metricNames)');
 assert.ok(gate>=0&&allowed>gate&&allowed<source.indexOf('return <section'));
});
test('raw metricNames dictionary never crosses into comparison client props',()=>{
 assert.match(source,/metricNames=\{publicNames\}/);
 assert.doesNotMatch(source,/metricNames=\{metricNames\}/);
});
test('denied and non-ready comparisons cannot provide a metric allowlist',()=>{
 assert.match(source,/publicComparison\.kind==='ready'/);
 assert.match(source,/publicMetricNames\(publicComparison\.comparison\.metrics,metricNames\):undefined/);
});
test('server-only boundary still sanitizes all individual and corporate projections',()=>{
 assert.match(source,/^import 'server-only';/);
 for(const name of ['redactCompetencyView(safe.competencies)',
   'publicExperienceView(safe.experience)','publicEnterpriseView(safe.enterprise)',
   'publicMetricNames(publicComparison.comparison.metrics,metricNames)']){
  assert.ok(source.includes(name),name);
 }
});
