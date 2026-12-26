import test from 'node:test';
import assert from 'node:assert/strict';
import {publicAssignmentCount,publicEnterpriseView} from './enterprise-public.ts';
import {validEnterpriseSnapshot} from './enterprise-projection.ts';

const hidden=(metric)=>({kind:'withheld',metric,reason:'complementary'});
const fixture=(assignmentCount=1)=>({kind:'ready',source:'authorized_enterprise_aggregate_v1',
 snapshot:{contractVersion:1,organizationId:'tenant_a',readAt:'2026-10-27T20:00:00.000Z',
  privacy:{threshold:5,complementarySuppressionChecked:true},
  metrics:{participation:hidden('participation'),coverage:hidden('coverage')},
  campaigns:[{id:'campaign_1',title:'Campaña ficticia',status:'active',scenarioCount:2,
   participation:hidden('participation')}],
  scenarios:[{id:'scenario_1',title:'Escenario ficticio',version:1,state:'published',
   assignmentCount,coverage:hidden('coverage')}],
 }});
test('1–4 assignment counts are suppressed from serialized client props',()=>{
 for(const n of [1,2,3,4]){
  const out=publicEnterpriseView(fixture(n));
  assert.equal(out.kind,'ready');
  assert.equal(out.snapshot.scenarios[0].assignmentCount,null);
  assert.equal(JSON.stringify(out).includes('"assignmentCount":'+n),false);
 }
});
test('zero, five and larger counts remain as authorized',()=>{
 for(const n of [0,5,10]){
  const out=publicEnterpriseView(fixture(n));
  assert.equal(out.kind,'ready');
  assert.equal(out.snapshot.scenarios[0].assignmentCount,n);
 }
});
test('null remains null and invalid values fail closed',()=>{
 assert.equal(publicAssignmentCount(null),null);
 for(const value of [-1,1.5,Infinity,NaN,Number.MAX_SAFE_INTEGER+1])
  assert.equal(publicAssignmentCount(value),null);
});
test('scenario inventory counts remain visible as non-person data',()=>{
 const out=publicEnterpriseView(fixture(2));
 assert.equal(out.kind,'ready');
 assert.equal(out.snapshot.campaigns[0].scenarioCount,2);
});
test('server copy never mutates canonical snapshot',()=>{
 const source=fixture(4),before=JSON.stringify(source);
 publicEnterpriseView(source);
 assert.equal(JSON.stringify(source),before);
});
test('new public object is detached from mutable server state',()=>{
 const source=fixture(5),out=publicEnterpriseView(source);
 source.snapshot.scenarios[0].title='Changed in server memory';
 source.snapshot.metrics.participation.reason='unavailable';
 assert.equal(out.snapshot.scenarios[0].title,'Escenario ficticio');
 assert.equal(out.snapshot.metrics.participation.reason,'complementary');
});
test('unexpected original member IDs cannot cross into published DTO',()=>{
 const source=fixture(6);
 source.snapshot.scenarios[0].memberIds=['SECRET_PERSON'];
 source.snapshot.organizerEmail='secret@invalid.test';
 assert.deepEqual(publicEnterpriseView(source),{kind:'denied'});
});
test('denied, loading and unavailable views discard stale payloads',()=>{
 for(const kind of ['denied','loading','error','empty','unavailable','insufficient']){
  assert.deepEqual(publicEnterpriseView({kind,snapshot:fixture().snapshot}),{kind});
 }
});
test('privacy threshold and withheld cell structure are revalidated',()=>{
 const bad=fixture(5);bad.snapshot.privacy.threshold=1;
 assert.deepEqual(publicEnterpriseView(bad),{kind:'denied'});
 const extra=fixture(6);extra.snapshot.metrics.participation.numerator=2;
 assert.deepEqual(publicEnterpriseView(extra),{kind:'denied'});
});
test('sanitized DTO remains valid for the existing enterprise widget',()=>{
 const out=publicEnterpriseView(fixture(4));
 assert.equal(out.kind,'ready');
 assert.equal(validEnterpriseSnapshot(out.snapshot),true);
});
