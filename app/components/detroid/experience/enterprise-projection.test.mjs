import test from 'node:test';
import assert from 'node:assert/strict';
import {validEnterpriseSnapshot,enterpriseMetricRate,enterprisePage,ENTERPRISE_PAGE_SIZE} from './enterprise-projection.ts';

const published=(metric='participation',numerator=7,denominator=10,population=10)=>({
  kind:'published',metric,numerator,denominator,population,privacyChecked:true
});
const withheld=(metric='participation',reason='small_group')=>({kind:'withheld',metric,reason});
const fixture=()=>({
  contractVersion:1,organizationId:'org_a',readAt:'2026-10-27T04:00:00.000Z',
  privacy:{threshold:5,complementarySuppressionChecked:true},
  metrics:{participation:published(),coverage:withheld('coverage','complementary')},
  campaigns:[{id:'camp_a',title:'Caso simulado',status:'active',scenarioCount:1,participation:published()}],
  scenarios:[{id:'scene_a',title:'Escenario ficticio',version:1,state:'published',assignmentCount:1,coverage:withheld('coverage')}]
});
test('accepts a strictly aggregate, authorized-shaped snapshot',()=>{
  assert.equal(validEnterpriseSnapshot(fixture()),true);
});
test('suppressed group has zero numerical fields and never produces a rate',()=>{
  const cell=withheld();assert.equal(enterpriseMetricRate(cell),null);
  const bad=fixture();bad.metrics.coverage={...withheld('coverage'),numerator:2};
  assert.equal(validEnterpriseSnapshot(bad),false);
});
test('rejects any published group smaller than five',()=>{
  for(const n of [0,1,2,3,4]){
    const x=fixture();x.campaigns[0].participation=published('participation',n,n,n);
    assert.equal(validEnterpriseSnapshot(x),false);
  }
});
test('rejects missing server complementary-suppression assertion',()=>{
  const x=fixture();x.privacy.complementarySuppressionChecked=false;
  assert.equal(validEnterpriseSnapshot(x),false);
});
test('rejects wrong organization id, malformed timestamps and nonfinite aggregates',()=>{
  for(const id of ['', '../org', '__proto__']){
    const x=fixture();x.organizationId=id;assert.equal(validEnterpriseSnapshot(x),false);
  }
  const d=fixture();d.readAt='2026-02-30T00:00:00.000Z';assert.equal(validEnterpriseSnapshot(d),false);
  const n=fixture();n.metrics.participation=published('participation',Infinity,10,10);
  assert.equal(validEnterpriseSnapshot(n),false);
});
test('never accepts raw participant lists or cross-scope identifiers in rows',()=>{
  const x=fixture();x.campaigns[0].participantIds=['user_a'];
  assert.equal(validEnterpriseSnapshot(x),false);
  const y=fixture();y.scenarios[0].organizationId='another';
  assert.equal(validEnterpriseSnapshot(y),false);
});
test('rate is descriptive only when count and denominator are valid',()=>{
  assert.equal(enterpriseMetricRate(published('participation',7,10,10)),70);
  assert.equal(enterpriseMetricRate(published('coverage',1,8,12)),12.5);
  assert.equal(enterpriseMetricRate({...published(),numerator:11}),null);
});
test('empty campaign/scenario lists are permitted without inventing data',()=>{
  const x=fixture();x.campaigns=[];x.scenarios=[];
  assert.equal(validEnterpriseSnapshot(x),true);
});
test('pagination caps 100 synthetic rows to five rendered at a time',()=>{
  const rows=Array.from({length:100},(_,i)=>({id:'id_'+i}));
  assert.equal(enterprisePage(rows,0).rows.length,ENTERPRISE_PAGE_SIZE);
  assert.equal(enterprisePage(rows,99).rows.length,5);
  assert.equal(enterprisePage(rows,NaN).page,0);
});
test('invalid / duplicate items fail closed',()=>{
  const d=fixture();d.campaigns.push({...d.campaigns[0]});
  assert.equal(validEnterpriseSnapshot(d),false);
  const x=fixture();x.scenarios=[null];
  assert.doesNotThrow(()=>assert.equal(validEnterpriseSnapshot(x),false));
});
test('aggregate numerator, denominator and population cannot be inconsistent',()=>{
  for(const c of [published('participation',11,10,10),published('participation',2,10,9),published('participation',2,0,9)]){
    const x=fixture();x.metrics.participation=c;
    assert.equal(validEnterpriseSnapshot(x),false);
  }
});
