import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const source=readFileSync(new URL('./public-experience.ts',import.meta.url),'utf8');
const surface=readFileSync(new URL('./experience-surface.tsx',import.meta.url),'utf8');
test('the sanitizer uses the canonical engine company rule',()=>{
 assert.match(source,/validSimulatedCompanyName\(j\.company\)/);
 assert.doesNotMatch(source,/label\(j\.company,160\)/);
});
test('all three observed metric sources use prototype-safe copies',()=>{
 assert.match(source,/sanitizedJourneyMetrics\(d\.before\)/);
 assert.match(source,/sanitizedJourneyMetrics\(d\.after\)/);
 assert.match(source,/sanitizedJourneyMetrics\(e\.delta\)/);
 assert.doesNotMatch(source,/const metrics=\(v:unknown\)/);
});
test('stage progress cannot move impossible counts into React',()=>{
 assert.match(source,/validStageCounts\(s\.completedSteps,s\.totalSteps\)/);
});
test('the server gate precedes the sanitized personal journey',()=>{
 assert.match(surface,/^import 'server-only';/);
 assert.ok(surface.indexOf('gateExperienceViews(lease, views)')<
   surface.indexOf('publicExperienceView(safe.experience)'));
 assert.match(surface,/view=\{publicExperience\}/);
 assert.doesNotMatch(surface,/view=\{safe\.experience\}/);
});
test('engine safety helpers contain no UI fetch or privileged writes',()=>{
 const helper=readFileSync(new URL('./journey-input-guards.ts',import.meta.url),'utf8');
 assert.doesNotMatch(helper,/\bfetch\s*\(|\bsupabase\b|\bstripe\b|\blocalStorage\b/i);
});
