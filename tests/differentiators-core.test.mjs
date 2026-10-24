import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {DIFFERENTIATORS,careerGpsSnapshot,skillProofSnapshot,verifiedProjectCount} from '../lib/differentiators-core.mjs';
const scope={userId:'alice',organizationId:'org-one'};
const skill=(key,level,count,expected,weight='medium')=>({key,name:key,level,count,expected,weight});
const evidence=(key,overrides={})=>({user_id:'alice',organization_id:'org-one',kind:'project',assistance:'independent',review_source:'manager',critical_errors:[],independent_key:key,observed_at:'2026-10-20T13:00:00Z',...overrides});
test('five differentiators are individually identified and all link to a working view',()=>{
 assert.deepEqual(DIFFERENTIATORS.map(x=>x.key),['mission-control','skillproof','career-gps','team-radar','scenario-studio']);
 assert.equal(DIFFERENTIATORS.filter(x=>x.status==='planned').length,0);
 assert.ok(DIFFERENTIATORS.every(x=>x.status==='planned'?x.href===null:typeof x.href==='string'));
});
test('SkillProof never treats a lesson or only one record as demonstrated',()=>{
 const r=skillProofSnapshot([skill('a',2,3,3),skill('b',3,2,3),skill('c',3,3,3),skill('d',0,0,null)],[],scope);
 assert.equal(r.demonstrated,1);assert.equal(r.practiced,2);assert.equal(r.developing,1);
});
test('project proof counts independent keys once, never self-review or critical failures',()=>{
 const rows=[evidence('one'),evidence('one',{observed_at:'2026-10-21T13:00:00Z'}),evidence('two',{kind:'capstone',review_source:'admin'}),evidence('three',{review_source:'self'}),evidence('four',{critical_errors:['risk']}),evidence('five',{organization_id:'org-two'}),evidence('six',{user_id:'bob'}),evidence('seven',{kind:'exercise'}),evidence('eight',{observed_at:'bad date'})];
 assert.equal(verifiedProjectCount(rows,scope),2);
});
test('personal and company proofs do not leak across scopes',()=>{
 const records=[evidence('org1'),evidence('org2',{organization_id:'org-two'}),evidence('personal',{organization_id:null})];
 assert.equal(verifiedProjectCount(records,scope),1);
 assert.equal(verifiedProjectCount(records,{userId:'alice',organizationId:'org-two'}),1);
 assert.equal(verifiedProjectCount(records,{userId:'alice',organizationId:null}),1);
});
test('Career GPS prioritizes high importance then verified deficits',()=>{
 const out=careerGpsSnapshot([skill('low',0,0,4,'low'),skill('high-small',2,3,3,'high'),skill('high-large',0,0,4,'high'),skill('passed',3,3,3,'high')]);
 assert.equal(out.covered,1);assert.equal(out.considered,4);assert.deepEqual(out.topPriorities.map(x=>x.key),['high-large','high-small','low']);
});
test('Career GPS does not infer a job profile or provide a hiring percentage',()=>{
 const out=careerGpsSnapshot([skill('unknown',4,4,null)]);assert.equal(out.hasProfile,false);assert.equal(out.considered,0);assert.equal(out.covered,0);assert.equal('percent' in out,false);
});
test('untrusted malformed rows are not converted into achievements',()=>{
 const out=skillProofSnapshot([skill('a',99,999,2),skill('b',3,-1,3),null,skill('b',3,5,3)],[],scope);
 assert.equal(out.demonstrated,0);assert.equal(out.skills.length,2);
});
test('private pilot route requires session and does not bypass existing evidence access',()=>{
 const src=fs.readFileSync('app/diferenciadores/page.tsx','utf8');
 assert.match(src,/accountNavigation\(\)/);assert.match(src,/redirect\('\/login'\)/);
 assert.match(src,/trainingPerson\(account\.user\.id,org\)/);
 assert.doesNotMatch(src,/createAdminSupabase|share_token|stripe|fetch\(/i);
});

import { skillProofBreakdown, missionList, teamRadar, scenarioCatalog } from '../lib/differentiators-core.mjs';
const now = Date.parse('2026-11-10T12:00:00Z');
const ev = (id, src, score, observed, extra = {}) => ({ id: String(id), independent_key: 'k' + id, activity_key: 'a' + id, kind: 'deliverable', review_source: src, critical_errors: [], competency_scores: { communication: score }, observed_at: observed, ...extra });

test('4.2 SkillProof breakdown: only human-reviewed, valid evidence; old evidence flagged for renewal', () => {
  const items = skillProofBreakdown([ev(1, 'manager', 3, '2026-10-01T00:00:00Z'), ev(2, 'self', 4, '2026-10-02T00:00:00Z'), ev(3, 'admin', 2, '2025-01-01T00:00:00Z'), ev(4, 'manager', 4, '2026-10-03T00:00:00Z', { critical_errors: ['x'] })], 'communication', now);
  assert.deepEqual(items.map(i => [i.id, i.freshness]), [['1', 'current'], ['3', 'renew']]);
});

test('4.4 Mission Control: pending first by due date, overdue counted', () => {
  const r = missionList([{ activity_key: 'x', title: 'B', due_at: '2026-11-20T00:00:00Z' }, { activity_key: 'y', title: 'A', due_at: '2026-11-01T00:00:00Z' }, { activity_key: 'z', title: 'C' }, { activity_key: 'w', title: 'Hecha' }], [{ activity_key: 'w', completed: true }], now);
  assert.deepEqual(r.items.map(i => i.key), ['y', 'x', 'z']); assert.equal(r.overdue, 1); assert.equal(r.pending, 3);
});

test('4.5 Team Radar hides groups under 5 and never returns people', () => {
  assert.deepEqual(teamRadar([{ gaps: ['a'] }, { gaps: ['a'] }]), { visible: false, size: 2, needs: [] });
  const r = teamRadar([{ gaps: ['a', 'a'] }, { gaps: ['a', 'b'] }, { gaps: [] }, { gaps: ['b'] }, { gaps: ['a'] }]);
  assert.deepEqual(r.needs, [{ key: 'a', count: 3, share: 60 }, { key: 'b', count: 2, share: 40 }]);
  assert.ok(!JSON.stringify(r).includes('user'));
});

test('4.6 Scenario Studio catalog is versioned with an explicit rubric', () => {
  const [s] = scenarioCatalog([{ key: 'k', title: 'T', role: 'R', steps: [{ options: [{ critical: true }, {}] }, { options: [{}] }] }], 'v1');
  assert.equal(s.version, 'v1'); assert.equal(s.steps, 2); assert.equal(s.critical, 1); assert.equal(s.rubric[0].min, 85);
});

test('guided, recognition, missing assistance and future observations cannot become independent proof',()=>{
 const now=Date.parse('2026-10-23T12:00:00Z');
 const rows=[evidence('valid'),evidence('guided',{assistance:'guided'}),evidence('recognition',{assistance:'recognition'}),evidence('missing',{assistance:undefined}),evidence('future',{observed_at:'2026-10-24T12:00:00Z'})];
 assert.equal(verifiedProjectCount(rows,scope,now),1);
});
