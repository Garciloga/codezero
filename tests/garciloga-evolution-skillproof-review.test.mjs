// Ported from PR #293 tests/skillproof-review.test.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as M from '../lib/evolution/skillproof/skillproof-review.ts';
const { openSkillProofReview, transitionSkillProofReview } = M;
const date = '2026-10-27T12:00:00Z';
const ev = (id, override={}) => ({evidenceId:id,organizationId:'org_1',subjectUserId:'user_1',competencyId:'skill_1',createdAt:'2026-10-20T00:00:00Z',verifiedAt:'2026-10-22T00:00:00Z',verifiedByUserId:'reviewer_1',status:'verified',revision:1,...override});
const evidence = () => [ev('ev_1'),ev('ev_2')];
const input = () => ({organizationId:'org_1',subjectUserId:'user_1',competencyId:'skill_1',reviewedAt:date,evidence:evidence()});
const begin = () => openSkillProofReview('proof_1','user_1',input());
const actor = (changes={}) => ({organizationId:'org_1',userId:'reviewer_2',mayReview:true,mayRevoke:true,...changes});
const command = (changes={}) => ({actionId:'action_1',kind:'approve',reviewerUserId:'reviewer_2',decidedAt:'2026-10-28T12:00:00Z',expectedRevision:1,reasonCode:'independent-review',...changes});
const failure = (result,reason)=>{assert.equal(result.ok,false);assert.equal(result.reason,reason);};

test('candidate pins evidence revision and has no issued credential',()=>{
 const result=begin();assert.equal(result.ok,true);assert.equal(result.value.status,'pending');
 assert.deepEqual(result.value.sources,[{evidenceId:'ev_1',revision:1},{evidenceId:'ev_2',revision:1}]);
 assert.equal(result.value.isCredential,false);assert.equal(result.value.revision,1);
});
test('independent approval is auditable, never an awarded skill',()=>{
 const result=transitionSkillProofReview(begin().value,command(),actor(),evidence());
 assert.equal(result.ok,true);assert.equal(result.value.status,'approved');assert.equal(result.value.revision,2);
 assert.equal(result.value.events[0].from,'pending');assert.equal(result.value.events[0].to,'approved');
 assert.equal('verifiedLevel' in result.value,false);assert.equal(result.value.isCredential,false);
});
test('approval requires refreshed evidence and exact version pins',()=>{
 const before=begin().value;
 failure(transitionSkillProofReview(before,command(),actor()),'INVALID_EVIDENCE');
 failure(transitionSkillProofReview(before,command(),actor(),[ev('ev_1'),ev('ev_2',{revision:2})]),'STALE_EVIDENCE');
 failure(transitionSkillProofReview(before,command(),actor(),[ev('ev_1'),ev('ev_3')]),'STALE_EVIDENCE');
 failure(transitionSkillProofReview(before,command(),actor(),[ev('ev_1'),ev('ev_2',{status:'revoked'})]),'INVALID_EVIDENCE');
});
test('wrong actor and cross-tenant requests are denied',()=>{
 const before=begin().value;
 failure(transitionSkillProofReview(before,command(),actor({organizationId:'org_2'}),evidence()),'TENANT_MISMATCH');
 failure(transitionSkillProofReview(before,command(),actor({userId:'other'}),evidence()),'INVALID_ACTOR');
 failure(transitionSkillProofReview(before,command(),actor({mayReview:false}),evidence()),'FORBIDDEN');
 failure(transitionSkillProofReview(before,command({reviewerUserId:'user_1'}),actor({userId:'user_1'}),evidence()),'FORBIDDEN');
 failure(transitionSkillProofReview(before,command({reviewerUserId:'reviewer_1'}),actor({userId:'reviewer_1'}),evidence()),'FORBIDDEN');
});
test('exact replay is idempotent, altered replay and stale revisions denied',()=>{
 const a=transitionSkillProofReview(begin().value,command(),actor(),evidence()).value;
 const retry=transitionSkillProofReview(a,command(),actor());assert.equal(retry.ok,true);assert.strictEqual(retry.value,a);
 failure(transitionSkillProofReview(a,command({reasonCode:'another'}),actor()),'DUPLICATE_ACTION');
 failure(transitionSkillProofReview(a,command({actionId:'action_2'}),actor(),evidence()),'STALE_REVISION');
});
test('revoke requires separate authorization and is terminal',()=>{
 const approved=transitionSkillProofReview(begin().value,command(),actor(),evidence()).value;
 const revoke=command({actionId:'action_2',kind:'revoke',expectedRevision:2,reasonCode:'evidence-revoked'});
 failure(transitionSkillProofReview(approved,revoke,actor({mayRevoke:false})),'FORBIDDEN');
 const res=transitionSkillProofReview(approved,revoke,actor());assert.equal(res.ok,true);
 assert.equal(res.value.status,'revoked');assert.equal(res.value.events.length,2);
 failure(transitionSkillProofReview(res.value,command({actionId:'action_3',expectedRevision:3}),actor(),evidence()),'INVALID_TRANSITION');
});
test('rejection cannot be transformed into approval',()=>{
 const rejected=transitionSkillProofReview(begin().value,command({kind:'reject'}),actor());
 assert.equal(rejected.ok,true);assert.equal(rejected.value.status,'rejected');
 failure(transitionSkillProofReview(rejected.value,command({actionId:'action_2',expectedRevision:2}),actor(),evidence()),'INVALID_TRANSITION');
});
test('timestamps and invalid evidence fail closed',()=>{
 failure(transitionSkillProofReview(begin().value,command({decidedAt:'2026-10-25T00:00:00Z'}),actor(),evidence()),'INVALID_TIME');
 failure(transitionSkillProofReview(begin().value,command({expectedRevision:2}),actor(),evidence()),'STALE_REVISION');
 failure(openSkillProofReview('proof_1','user_1',{...input(),evidence:[ev('ev_1')]}),'INVALID_EVIDENCE');
});
