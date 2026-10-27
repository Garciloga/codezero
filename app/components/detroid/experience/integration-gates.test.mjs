import test from 'node:test';
import assert from 'node:assert/strict';
import {gateExperienceViews} from './integration-gates.ts';

const readAt='2026-10-27T07:00:00.000Z';
const personal={contractVersion:1,context:{kind:'individual',id:null},profileVersion:null,readAt,competencies:[]};
const organization=id=>({...personal,context:{kind:'organization',id}});
const hidden=metric=>({kind:'withheld',metric,reason:'small_group'});
const company=id=>({contractVersion:1,organizationId:id,readAt,
  privacy:{threshold:5,complementarySuppressionChecked:true},
  metrics:{participation:hidden('participation'),coverage:hidden('coverage')},campaigns:[],scenarios:[]});
const individualScope=()=>({kind:'individual',attempt:null,comparisonPair:null});
const views=()=>({experience:{kind:'empty'},
  competencies:{kind:'ready',source:'authorized_canonical_competency_view',snapshot:personal},
  comparison:{kind:'empty'},
  enterprise:{kind:'ready',source:'authorized_enterprise_aggregate_v1',snapshot:company('orgA')}});
const pair=()=>({kind:'saved_attempt_comparison',scenario:'case1',version:1,
  basis:'same_scenario_version',sameCase:true,requiresReview:true,grantsIndependentEvidence:false,
  left:{id:'a',revision:1},right:{id:'b',revision:2},decisions:[],metrics:[],
  assistance:{left:{guided:0,independent:0},right:{guided:0,independent:0}}});

test('loading lease drops all authorized snapshots, without partial access',()=>{
 const gated=gateExperienceViews({kind:'loading'},views());
 assert.deepEqual(Object.values(gated).map(v=>v.kind),['loading','loading','loading','loading']);
 assert.ok(Object.values(gated).every(v=>!Object.hasOwn(v,'snapshot')));
});
test('revoked lease removes all payloads, never stale organization data',()=>{
 const gated=gateExperienceViews({kind:'denied'},views());
 assert.deepEqual(Object.values(gated).map(v=>v.kind),['denied','denied','denied','denied']);
 assert.equal(JSON.stringify(gated).includes('orgA'),false);
});
test('individual display never receives enterprise dashboard',()=>{
 const gated=gateExperienceViews({kind:'ready',scope:individualScope()},views());
 assert.equal(gated.competencies.kind,'ready');
 assert.equal(gated.enterprise.kind,'denied');
});
test('corporate display blocks personal journeys and saved-pair comparison',()=>{
 const v=views();v.experience={kind:'ready',journey:{id:'a',revision:1}};
 const gated=gateExperienceViews({kind:'ready',scope:{kind:'organization',organizationId:'orgA'}},v);
 assert.equal(gated.experience.kind,'denied');
 assert.equal(gated.comparison.kind,'denied');
 assert.equal(gated.enterprise.kind,'ready');
});
test('cross-organization enterprise snapshot fails closed',()=>{
 const gated=gateExperienceViews({kind:'ready',scope:{kind:'organization',organizationId:'orgB'}},views());
 assert.equal(gated.enterprise.kind,'denied');
});
test('corporate competencies must match exact organization',()=>{
 const v=views();v.competencies.snapshot=organization('orgB');
 assert.equal(gateExperienceViews({kind:'ready',scope:{kind:'organization',organizationId:'orgA'}},v).competencies.kind,'denied');
 v.competencies.snapshot=organization('orgA');
 assert.equal(gateExperienceViews({kind:'ready',scope:{kind:'organization',organizationId:'orgA'}},v).competencies.kind,'ready');
});
test('individual cannot display corporate competencies',()=>{
 const v=views();v.competencies.snapshot=organization('orgA');
 assert.equal(gateExperienceViews({kind:'ready',scope:individualScope()},v).competencies.kind,'denied');
});
test('malformed purported ready snapshot fails closed',()=>{
 const v=views();v.enterprise.snapshot={...company('orgA'),privacy:{threshold:4,complementarySuppressionChecked:false}};
 assert.equal(gateExperienceViews({kind:'ready',scope:{kind:'organization',organizationId:'orgA'}},v).enterprise.kind,'denied');
});
test('no mutating source props and no retries from obsolete scopes',()=>{
 const v=views(),before=JSON.stringify(v);
 gateExperienceViews({kind:'ready',scope:{kind:'organization',organizationId:'other'}},v);
 assert.equal(JSON.stringify(v),before);
});
test('stale attempt revision is hidden even under individual lease',()=>{
 const v=views();v.experience={kind:'ready',journey:{id:'selected',revision:8}};
 const scope={...individualScope(),attempt:{id:'selected',revision:9}};
 assert.equal(gateExperienceViews({kind:'ready',scope},v).experience.kind,'denied');
 scope.attempt.revision=8;
 assert.equal(gateExperienceViews({kind:'ready',scope},v).experience.kind,'ready');
});
test('personal attempt is never displayed without selected attempt lease',()=>{
 const v=views();v.experience={kind:'ready',journey:{id:'other',revision:1}};
 assert.equal(gateExperienceViews({kind:'ready',scope:individualScope()},v).experience.kind,'denied');
});
test('saved pair is hidden without matching pair selection and revision',()=>{
 const v=views();v.comparison={kind:'ready',source:'authorized_personal_comparison',comparison:pair()};
 const scope=individualScope();
 assert.equal(gateExperienceViews({kind:'ready',scope},v).comparison.kind,'denied');
 scope.comparisonPair={left:{id:'a',revision:1},right:{id:'b',revision:2}};
 assert.equal(gateExperienceViews({kind:'ready',scope},v).comparison.kind,'ready');
 scope.comparisonPair.right.revision=3;
 assert.equal(gateExperienceViews({kind:'ready',scope},v).comparison.kind,'denied');
});
