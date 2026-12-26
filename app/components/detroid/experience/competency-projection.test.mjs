import test from 'node:test';
import assert from 'node:assert/strict';
import {validCanonicalCompetencySnapshot,coverageCounts,competencyPage,COMPETENCY_PAGE_SIZE} from './competency-projection.ts';
const fixture=()=>({
  contractVersion:1, context:{kind:'individual',id:null},profileVersion:null,readAt:'2026-10-26T20:00:00.000Z',
  competencies:[
    {key:'communication',name:'Comunicación',validatedLevel:null,provisionalLevel:null,evidenceCount:0,independentCaseCount:0,coverageState:'insufficient',requiredLevel:null,sourceRefs:[],lastReviewedAt:null},
    {key:'planning',name:'Planeación',validatedLevel:null,provisionalLevel:2,evidenceCount:1,independentCaseCount:1,coverageState:'pending_review',requiredLevel:3,sourceRefs:['ev-1'],lastReviewedAt:null},
    {key:'data',name:'Datos',validatedLevel:3,provisionalLevel:3,evidenceCount:3,independentCaseCount:3,coverageState:'sufficient',requiredLevel:4,sourceRefs:['ev-2','ev-3','ev-4'],lastReviewedAt:'2026-10-26T19:00:00.000Z'},
  ],
});
test('canonical version and individual context are accepted',()=>assert.equal(validCanonicalCompetencySnapshot(fixture()),true));
test('organization scope accepts nonempty tenant while blank scope is rejected',()=>{
  const good=fixture();good.context={kind:'organization',id:'tenant-1'};
  assert.equal(validCanonicalCompetencySnapshot(good),true);
  good.context.id='';assert.equal(validCanonicalCompetencySnapshot(good),false);
});
test('zero is never a validated level; null denotes no validated level',()=>{
  const value=fixture();value.competencies[0].validatedLevel=0;
  assert.equal(validCanonicalCompetencySnapshot(value),false);
  value.competencies[0].validatedLevel=null;
  assert.equal(validCanonicalCompetencySnapshot(value),true);
});
test('pending review must never claim sufficient coverage',()=>{
  const value=fixture();value.competencies[1].validatedLevel=2;
  assert.equal(validCanonicalCompetencySnapshot(value),false);
});
test('counts are coverage categories, not invented scores or percentages',()=>{
  assert.deepEqual(coverageCounts(fixture().competencies),{sufficient:1,pending_review:1,insufficient:1});
});
test('rejects corrupt or duplicate source refs and inflated independent case counts',()=>{
  const bad=fixture();bad.competencies[2].sourceRefs[1]='ev-2';assert.equal(validCanonicalCompetencySnapshot(bad),false);
  const badCount=fixture();badCount.competencies[1].independentCaseCount=2;assert.equal(validCanonicalCompetencySnapshot(badCount),false);
});
test('rejects untrusted timestamps and future review dates',()=>{
  for(const x of ['invalid','2026-02-30T12:00:00.000Z']){const bad=fixture();bad.readAt=x;assert.equal(validCanonicalCompetencySnapshot(bad),false)}
  const future=fixture();future.competencies[2].lastReviewedAt='2026-10-27T00:00:00.000Z';assert.equal(validCanonicalCompetencySnapshot(future),false);
});
test('rejected if untrusted profile or duplicate competency keys',()=>{
  const invalid=fixture();invalid.profileVersion=-1;assert.equal(validCanonicalCompetencySnapshot(invalid),false);
  const duplicated=fixture();duplicated.competencies[1].key='communication';assert.equal(validCanonicalCompetencySnapshot(duplicated),false);
});
test('filter, search and bounded pagination only use supplied competencies',()=>{
  const data=fixture().competencies;
  assert.equal(competencyPage(data,'PLANE','all',0).rows[0].key,'planning');
  assert.equal(competencyPage(data,'','pending_review',0).total,1);
  assert.equal(competencyPage(data,'zz','all',0).rows.length,0);
  const long=Array.from({length:10000},(_,i)=>({...data[0],key:'k'+i}));
  assert.equal(competencyPage(long,'','all',Infinity).rows.length,COMPETENCY_PAGE_SIZE);
  assert.equal(competencyPage(long,'','all',999999).rows.length,4);
});
test('malformed nested values fail without throwing',()=>{
  for(const x of [{...fixture(),context:null},{...fixture(),competencies:[null]},{...fixture(),competencies:[{...fixture().competencies[0],sourceRefs:null}]}]){
    assert.doesNotThrow(()=>assert.equal(validCanonicalCompetencySnapshot(x),false));
  }
});
