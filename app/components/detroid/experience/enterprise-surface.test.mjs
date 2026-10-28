import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const source=readFileSync(new URL('./experience-surface.tsx',import.meta.url),'utf8');

test('enterprise redaction follows server-side presentation gate',()=>{
 const gate=source.indexOf('gateExperienceViews(lease, views)');
 const clean=source.indexOf('publicEnterpriseView(safe.enterprise)');
 assert.ok(gate>=0&&clean>gate&&clean<source.indexOf('return <section'));
});
test('corporate widget receives only a sanitized snapshot',()=>{
 assert.match(source,/view=\{publicEnterprise\}/);
 assert.doesNotMatch(source,/view=\{safe\.enterprise\}/);
});
test('corporate React key uses sanitized state',()=>{
 assert.match(source,/publicEnterprise\.kind==='ready'/);
 assert.doesNotMatch(source,/safe\.enterprise\.snapshot\.readAt/);
});
test('component boundary remains server-only',()=>{
 assert.match(source,/^import 'server-only';/);
 assert.doesNotMatch(source,/^\s*['"]use client['"];?/m);
});
