import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {DIFFERENTIATORS,careerGpsSnapshot,skillProofSnapshot,verifiedProjectCount} from '../lib/differentiators-core.mjs';
const scope={userId:'alice',organizationId:'org-one'};
const skill=(key,level,count,expected,weight='medium')=>({key,name:key,level,count,expected,weight});
const evidence=(key,overrides={})=>({user_id:'alice',organization_id:'org-one',kind:'project',review_source:'manager',critical_errors:[],independent_key:key,observed_at:'2026-10-20T13:00:00Z',...overrides});
test('five differentiators are individually identified and future modules remain off',()=>{
 assert.deepEqual(DIFFERENTIATORS.map(x=>x.key),['mission-control','skillproof','career-gps','team-radar','scenario-studio']);
 assert.equal(DIFFERENTIATORS.filter(x=>x.status==='planned').length,2);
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
