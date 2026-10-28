import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const source=readFileSync(new URL('./experience-surface.tsx',import.meta.url),'utf8');

test('the Server Component remains a server-only RSC boundary',()=>{
 assert.match(source,/^import 'server-only';/);
 assert.doesNotMatch(source,/^\s*['"]use client['"];?/m);
});
test('the exact authorized presentation gate runs before comparison redaction',()=>{
 const gate=source.indexOf('gateExperienceViews(lease, views)');
 const sanitize=source.indexOf('publicComparisonView(safe.comparison)');
 assert.ok(gate>=0&&sanitize>gate&&sanitize<source.indexOf('return <section'));
});
test('client widgets receive the independent public comparison, never raw data',()=>{
 assert.match(source,/view=\{publicComparison\}/);
 assert.doesNotMatch(source,/view=\{safe\.comparison\}/);
});
test('metric label allowlist is derived from the redacted comparison only',()=>{
 assert.match(source,/publicComparison\.kind==='ready'/);
 assert.match(source,/publicMetricNames\(publicComparison\.comparison\.metrics,metricNames\)/);
 assert.doesNotMatch(source,/publicMetricNames\(safe\.comparison\.comparison\.metrics,metricNames\)/);
});
test('individual comparison is not mounted in the organization surface',()=>{
 const corporate=source.slice(source.lastIndexOf('return <div className={styles.root} lang={locale}>'));
 assert.doesNotMatch(corporate,/<SavedAttemptComparison/);
});
