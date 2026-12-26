import test from 'node:test';
import assert from 'node:assert/strict';
import { canonicalCompetencyView } from '../lib/detroid/competency-view.ts';
import { COMPETENCIES, competencyProfile } from '../lib/competency-matrix.ts';
const now = new Date('2026-10-26T12:00:00Z');
const scope = {userId:'u', organizationId:'o'};
const row = (id, patch={}) => ({id,user_id:'u',organization_id:'o',activity_key:id,independent_key:id,kind:'deliverable',competency_scores:{communication:3},assistance:'independent',review_source:'manager',observed_at:'2026-10-01T12:00:00Z',critical_errors:[],...patch});
const read = (rows,s=scope) => canonicalCompetencyView(rows,s,null,now);
test('preserves all ten keys and marks missing evidence as unknown',()=>{
 const v=read([]); assert.deepEqual(v.competencies.map(c=>c.key),Object.keys(COMPETENCIES));
 assert.equal(v.competencies.length,10);
 for(const c of v.competencies){assert.equal(c.validatedLevel,null);assert.equal(c.coverageState,'insufficient');assert.deepEqual(c.sourceRefs,[]);}
});
test('excludes other users, tenants and personal context before calculation',()=>{
 const rows=[row('a'),row('b',{organization_id:'other'}),row('c',{user_id:'other'}),row('d',{organization_id:null})];
 assert.deepEqual(read(rows),read([rows[0]]));
 assert.deepEqual(read(rows,{userId:'u',organizationId:null}).competencies[0].sourceRefs,['d']);
});
test('retains exact legacy validated levels and independent evidence counts',()=>{
 const rows=['a','b','c'].map(id=>row(id));
 const legacy=competencyProfile(rows,null,now),view=read(rows);
 for(let i=0;i<10;i++){
  assert.equal(view.competencies[i].validatedLevel,legacy.competencies[i].level||null);
  assert.equal(view.competencies[i].independentCaseCount,legacy.competencies[i].count);
 }
 assert.equal(view.competencies[0].validatedLevel,3);
});
test('self review and unreviewed complex submissions do not grant a level',()=>{
 const rows=['a','b','c'].map(id=>row(id,{review_source:'self',activity_key:'cs-decision-evidence-v2'}));
 const c=read(rows).competencies[0];assert.equal(c.validatedLevel,null);assert.equal(c.coverageState,'pending_review');assert.equal(c.lastReviewedAt,null);
});
test('retries do not add evidence and corrupt duplicate IDs fail closed',()=>{
 const a=row('a');assert.deepEqual(read([a,a]),read([a]));
 assert.throws(()=>read([a,{...a,independent_key:'forged'}]),/CONFLICTING_EVIDENCE_ID/);
 const c=read([row('a'),row('b'),row('c',{independent_key:'a'})]).competencies[0];
 assert.equal(c.independentCaseCount,2);assert.equal(c.validatedLevel,null);
});
test('future and invalid timestamps never leak into counts or review timestamps',()=>{
 const v=read([row('a',{observed_at:'2030-01-01'}),row('b',{observed_at:'invalid'})]);assert.deepEqual(v,read([]));
});
test('critical errors cannot be laundered by a later self review',()=>{
 const rows=[row('a',{critical_errors:['unsafe']}),row('self',{independent_key:'a',review_source:'self',observed_at:'2026-10-20'}),row('b'),row('c')];
 assert.equal(read(rows).competencies[0].validatedLevel,null);
});
test('projection does not mutate evidence and honors explicit profile version',()=>{
 const rows=[row('a')],before=structuredClone(rows);read(rows);assert.deepEqual(rows,before);
 const profile={version:7,position_key:'custom',weights:{},expected:{communication:3}};
 const v=canonicalCompetencyView(rows,scope,profile,now);assert.equal(v.profileVersion,7);assert.equal(v.competencies[0].requiredLevel,3);
});
test('invalid scope and read time fail explicitly',()=>{
 assert.throws(()=>read([],{userId:' ',organizationId:null}),/INVALID_EVIDENCE_SCOPE/);
 assert.throws(()=>canonicalCompetencyView([],scope,null,new Date('invalid')),/INVALID_READ_TIME/);
});
