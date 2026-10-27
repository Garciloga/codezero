import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const source=readFileSync(new URL('./experience-surface.tsx',import.meta.url),'utf8');

test('personal view redaction runs after the authorized scope gate',()=>{
 const gate=source.indexOf('gateExperienceViews(lease, views)');
 const redact=source.indexOf('publicExperienceView(safe.experience)');
 assert.ok(gate>0&&redact>gate&&redact<source.indexOf('return <section'));
});
test('no raw personal view props cross the server/client boundary',()=>{
 assert.match(source,/view=\{publicExperience\}/);
 assert.doesNotMatch(source,/view=\{safe\.experience\}/);
});
test('tree consumes sanitized recorded path only',()=>{
 assert.match(source,/publicExperience\.kind==='ready'&&\s*<DetroidDecisionTree/);
 assert.match(source,/journey=\{publicExperience\.journey\}/);
});
test('server-only composition never transitions to use client',()=>{
 assert.match(source,/^import 'server-only';/);
 assert.doesNotMatch(source,/^\s*['"]use client['"];?/m);
});
