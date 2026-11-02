import test from 'node:test';
import assert from 'node:assert/strict';
import {ENTRY_PATHS,EXAMPLE_TEAM,REFLECTION_SKILLS,reflectionResult} from '../lib/skills-intelligence/public-experience.ts';
test('onboarding never routes the public visitor to a fabricated endpoint',()=>{
 assert.equal(ENTRY_PATHS.professional.href,'/programas');
 assert.equal(ENTRY_PATHS.leader.href,'/teams');
 assert.equal(ENTRY_PATHS.company.href,'/companies');
});
test('partial or invalid self reflection never produces a diagnostic result',()=>{
 assert.equal(reflectionResult({}).ready,false);
 assert.equal(reflectionResult({diagnosis:9,communication:2,deescalation:2,documentation:2}).ready,false);
});
test('self reflection takes the lowest perceived skill, not a clinical score',()=>{
 const answer={diagnosis:2,communication:2,deescalation:0,documentation:1};
 const result=reflectionResult(answer);
 assert.equal(result.ready,true);
 assert.equal(result.focus.key,'deescalation');
 assert.equal(result.answered,REFLECTION_SKILLS.length);
});
test('public executive scenario carries synthetic-only five-member counts',()=>{
 assert.equal(EXAMPLE_TEAM.length,5);
 assert.equal(new Set(EXAMPLE_TEAM.map(p=>p.name)).size,5);
 assert.ok(EXAMPLE_TEAM.every(p=>p.progress>=0&&p.progress<=100));
});
