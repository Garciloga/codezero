import test from 'node:test';
import assert from 'node:assert/strict';
import {redactCompetencyView, validPublicCompetencySnapshot} from './competency-public.ts';

const time='2026-10-27T12:00:00.000Z';
const original=()=>({kind:'ready',source:'authorized_canonical_competency_view',snapshot:{
  contractVersion:1,context:{kind:'individual',id:null},profileVersion:2,readAt:time,
  competencies:[{key:'teamwork',name:'Trabajo en equipo',validatedLevel:2,provisionalLevel:2,
    evidenceCount:2,independentCaseCount:1,coverageState:'sufficient',requiredLevel:3,
    sourceRefs:['SECRET_EVIDENCE_1','SECRET_EVIDENCE_2'],lastReviewedAt:'2026-10-26T12:00:00.000Z'}]
}});

test('public view excludes source IDs from client-ready JSON',()=>{
 const result=redactCompetencyView(original());
 assert.equal(result.kind,'ready');
 assert.equal(result.source,'authorized_public_competency_view');
 assert.equal(validPublicCompetencySnapshot(result.snapshot),true);
 assert.equal(JSON.stringify(result).includes('SECRET_EVIDENCE_'),false);
 assert.ok(!Object.hasOwn(result.snapshot.competencies[0],'sourceRefs'));
});
test('canonical view remains unchanged',()=>{
 const source=original(),before=JSON.stringify(source);
 redactCompetencyView(source);assert.equal(JSON.stringify(source),before);
});
test('public view contains only explicitly whitelisted fields',()=>{
 const view=original();view.snapshot.additionalPrivateField='secret';
 view.snapshot.competencies[0].userEmail='private@example.test';
 const out=redactCompetencyView(view);
 assert.equal(out.kind,'ready');
 assert.equal(JSON.stringify(out).includes('private@example.test'),false);
 assert.equal(JSON.stringify(out).includes('additionalPrivateField'),false);
});
test('denied, error, loading and empty contain no prior data',()=>{
 for(const kind of ['denied','error','loading','empty','unavailable']){
  assert.deepEqual(redactCompetencyView({kind,snapshot:original().snapshot}),{kind});
 }
});
test('malformed canonical source fails closed instead of leaking raw data',()=>{
 const view=original();view.snapshot.competencies[0].evidenceCount=3;
 assert.deepEqual(redactCompetencyView(view),{kind:'denied'});
});
test('public schema refuses reinserted sourceRefs and private fields',()=>{
 const out=redactCompetencyView(original());const row=out.snapshot.competencies[0];
 row.sourceRefs=['SECRET'];assert.equal(validPublicCompetencySnapshot(out.snapshot),false);
});
test('public schema refuses contradictory levels or timestamps',()=>{
 const out=redactCompetencyView(original());out.snapshot.competencies[0].validatedLevel=null;
 assert.equal(validPublicCompetencySnapshot(out.snapshot),false);
 const alt=redactCompetencyView(original());alt.snapshot.competencies[0].lastReviewedAt='2027-01-01T00:00:00.000Z';
 assert.equal(validPublicCompetencySnapshot(alt.snapshot),false);
});
test('organization scope survives redaction but adds no user identity',()=>{
 const view=original();view.snapshot.context={kind:'organization',id:'org_a'};
 const result=redactCompetencyView(view);
 assert.equal(result.kind,'ready');assert.equal(result.snapshot.context.id,'org_a');
 assert.equal(JSON.stringify(result).includes('userId'),false);
});
test('unsupported prototype, extra top-level metadata and duplicate keys are rejected',()=>{
 const snap=redactCompetencyView(original()).snapshot;
 assert.equal(validPublicCompetencySnapshot(Object.assign(Object.create({secret:1}),snap)),false);
 snap.ownerEmail='secret';assert.equal(validPublicCompetencySnapshot(snap),false);
 const two=redactCompetencyView(original()).snapshot;
 two.competencies.push({...two.competencies[0]});assert.equal(validPublicCompetencySnapshot(two),false);
});
