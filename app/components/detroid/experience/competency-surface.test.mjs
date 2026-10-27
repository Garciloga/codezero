import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const code=readFileSync(new URL('./experience-surface.tsx',import.meta.url),'utf8');
test('render boundary is server-only',()=>{
 assert.match(code,/^import 'server-only';/);
 assert.doesNotMatch(code,/^\s*['"]use client['"];/m);
});
test('presentation authorization precedes competency redaction',()=>{
 const gate=code.indexOf('gateExperienceViews(lease, views)');
 const redact=code.indexOf('redactCompetencyView(safe.competencies)');
 assert.ok(gate>0&&redact>gate&&code.indexOf('return <section')>redact);
});
test('client competency widgets get sanitized results only',()=>{
 assert.match(code,/view=\{publicCompetencies\}/g);
 assert.doesNotMatch(code,/view=\{safe\.competencies\}/);
});
test('other authorized visual panels retain the same guarded sources',()=>{
 for(const key of ['safe.experience','safe.comparison','safe.enterprise']){
  assert.ok(code.includes(key),key);
 }
});
