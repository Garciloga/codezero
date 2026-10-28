import test from 'node:test';
import assert from 'node:assert/strict';
import {inspectCorporateLineage} from '../lib/detroid/enterprise/lineage-preflight.ts';

function fixture(){
 const content={organizationId:'org_a',teamId:'team_a',id:'scenario_a',version:3,
  scenario:{id:'scenario_a',version:3},actors:[{id:'leader'},{id:'analyst'}],
  bindings:{nodeActors:{}},rubrics:[{id:'reasoning',requiresHumanReview:true}]};
 const editorial={state:'published',version:3,contentHash:'a'.repeat(64),publishedAt:'2026-10-27T12:00:00Z',
  review:{decision:'approve',privacyReviewed:true},content};
 const assignment={organizationId:'org_a',teamId:'team_a',assignmentId:'assignment_a',scenarioId:'scenario_a',scenarioVersion:3,
  scenarioHash:'a'.repeat(64),status:'closed',revision:4,seats:[{userId:'member_1',fictionalActorId:'leader'},{userId:'member_2',fictionalActorId:'analyst'}],
  decisions:[{userId:'member_1',command:{requestId:'decision_a'}},{userId:'member_2',command:{requestId:'decision_b'}}]};
 const evaluation={organizationId:'org_a',teamId:'team_a',assignmentId:'assignment_a',submissions:[
  {participantId:'member_1',status:'reviewed',deliverables:[{id:'del_1',kind:'analysis',body:'Reviewed fictional decision and context.',decisionSequences:[1]}],
   review:{outcome:'reviewed',reviewerId:'reviewer_1',notes:'Fictional coaching feedback after human review.',rubricFindings:[{rubricId:'reasoning',finding:'supported',observation:'Fictional evidence supports this decision.'}],learningNotes:['Refine communication during handoff.'],developmentActions:[{activityKey:'training_1',rationale:'Practice coordination consistently.'}]}},
  {participantId:'member_2',status:'submitted',deliverables:[{id:'del_2',kind:'action_plan',body:'Reviewed fictional follow-up and next steps.',decisionSequences:[2]}],review:null}
 ]};
 return {editorial,assignment,evaluation};
}
const result = f => inspectCorporateLineage(f);
test('valid cross-journal references are compatible',()=>assert.deepEqual(result(fixture()),{status:'compatible',failures:[]}));
test('does not leak tenant or participant IDs in response',()=>{const r=result(fixture());assert.ok(!JSON.stringify(r).includes('member_1'));assert.ok(!JSON.stringify(r).includes('org_a'));});
test('cross-company editorial reference blocks',()=>{const f=fixture();f.editorial.content.organizationId='org_b';assert.ok(result(f).failures.includes('SCENARIO_SCOPE_MISMATCH'));});
test('cross-team editorial reference blocks',()=>{const f=fixture();f.editorial.content.teamId='team_b';assert.ok(result(f).failures.includes('SCENARIO_SCOPE_MISMATCH'));});
test('outdated scenario version blocks',()=>{const f=fixture();f.assignment.scenarioVersion=2;assert.ok(result(f).failures.includes('SCENARIO_VERSION_MISMATCH'));});
test('tampered hash blocks',()=>{const f=fixture();f.assignment.scenarioHash='b'.repeat(64);assert.ok(result(f).failures.includes('SCENARIO_HASH_MISMATCH'));});
test('unreviewed or unapproved scenario blocks',()=>{const f=fixture();f.editorial.review.privacyReviewed=false;assert.ok(result(f).failures.includes('SCENARIO_NOT_APPROVED'));});
test('archived approved scenario is compatible with historical simulation',()=>{const f=fixture();f.editorial.state='archived';assert.equal(result(f).status,'compatible');});
test('cannot assign duplicate users or unknown fictional roles',()=>{const a=fixture();a.assignment.seats[1].userId='member_1';assert.ok(result(a).failures.includes('INVALID_SEATS'));const b=fixture();b.assignment.seats[1].fictionalActorId='fake';assert.ok(result(b).failures.includes('INVALID_SEATS'));});
test('decision by nonparticipant or duplicate request blocks',()=>{const a=fixture();a.assignment.decisions[0].userId='other_member';assert.ok(result(a).failures.includes('INVALID_DECISIONS'));const b=fixture();b.assignment.decisions[1].command.requestId='decision_a';assert.ok(result(b).failures.includes('INVALID_DECISIONS'));});
test('mismatched evaluation assignment or tenant blocks',()=>{const f=fixture();f.evaluation.assignmentId='other';assert.ok(result(f).failures.includes('EVALUATION_SCOPE_MISMATCH'));});
test('cannot evaluate an active team assignment',()=>{const f=fixture();f.assignment.status='active';assert.ok(result(f).failures.includes('EVALUATION_REQUIRES_CLOSURE'));});
test('evaluations cannot reference another participant decision',()=>{const f=fixture();f.evaluation.submissions[0].deliverables[0].decisionSequences=[2];assert.ok(result(f).failures.includes('INVALID_SUBMISSIONS'));});
test('all approved rubric references required for reviewed submissions',()=>{const f=fixture();f.evaluation.submissions[0].review.rubricFindings=[{rubricId:'invented'}];assert.ok(result(f).failures.includes('INVALID_REVIEW_RUBRICS'));});
test('reviewers cannot be the same as participants',()=>{const f=fixture();f.evaluation.submissions[0].review.reviewerId='member_1';assert.ok(result(f).failures.includes('INVALID_REVIEW_RUBRICS'));});
test('duplicate submissions and deliverables block',()=>{const f=fixture();f.evaluation.submissions.push(structuredClone(f.evaluation.submissions[0]));assert.ok(result(f).failures.includes('INVALID_SUBMISSIONS'));const g=fixture();g.evaluation.submissions[0].deliverables.push(structuredClone(g.evaluation.submissions[0].deliverables[0]));assert.ok(result(g).failures.includes('INVALID_SUBMISSIONS'));});
test('no evaluation is allowed for assignment-only preintegration check',()=>{const f=fixture();delete f.evaluation;assert.equal(result(f).status,'compatible');});
test('malformed and missing journal records fail closed',()=>{for(const x of [null,{}, {editorial:{},assignment:{}}, {editorial:{content:{}},assignment:{}}])assert.equal(result(x).status,'blocked');});

test('needs_changes submission requires an actual human review',()=>{
 const f=fixture();f.evaluation.submissions[0].status='needs_changes';f.evaluation.submissions[0].review=null;
 assert.ok(result(f).failures.includes('INVALID_REVIEW_RUBRICS'));
});
test('needs_changes submission rejects reviewer who is participant',()=>{
 const f=fixture();const s=f.evaluation.submissions[0];s.status='needs_changes';s.review.outcome='needs_changes';s.review.reviewerId='member_1';
 assert.ok(result(f).failures.includes('INVALID_REVIEW_RUBRICS'));
});
test('needs_changes submission rejects missing approved rubric',()=>{
 const f=fixture();const s=f.evaluation.submissions[0];s.status='needs_changes';s.review.outcome='needs_changes';s.review.rubricFindings=[];
 assert.ok(result(f).failures.includes('INVALID_REVIEW_RUBRICS'));
});
test('needs_changes submission rejects duplicate rubric findings',()=>{
 const f=fixture();const s=f.evaluation.submissions[0];s.status='needs_changes';s.review.outcome='needs_changes';s.review.rubricFindings.push({rubricId:'reasoning'});
 assert.ok(result(f).failures.includes('INVALID_REVIEW_RUBRICS'));
});
test('needs_changes submission rejects mismatch between status and review outcome',()=>{
 const f=fixture();f.evaluation.submissions[0].status='needs_changes';
 assert.ok(result(f).failures.includes('INVALID_REVIEW_RUBRICS'));
});
test('needs_changes with independent reviewer and every approved rubric remains compatible',()=>{
 const f=fixture();const s=f.evaluation.submissions[0];s.status='needs_changes';s.review.outcome='needs_changes';
 assert.deepEqual(result(f),{status:'compatible',failures:[]});
});


test('rejects an evaluation that claims reviewed status without any evidence',()=>{
 const f=fixture(); f.evaluation.submissions[0].deliverables=[];
 assert.ok(result(f).failures.includes('INVALID_SUBMISSIONS'));
});
test('rejects more than eight deliverables in one submission',()=>{
 const f=fixture();const source=f.evaluation.submissions[0].deliverables[0];
 f.evaluation.submissions[0].deliverables=Array.from({length:9},(_,i)=>({...source,id:'deliverable_'+i}));
 assert.ok(result(f).failures.includes('INVALID_SUBMISSIONS'));
});
test('rejects a forged unrecognized evidence kind',()=>{
 const f=fixture();f.evaluation.submissions[0].deliverables[0].kind='automatically_certified';
 assert.ok(result(f).failures.includes('INVALID_SUBMISSIONS'));
});
test('rejects evidence with missing or undersized explanatory text',()=>{
 for(const body of [undefined,'', 'Short reason']){
  const f=fixture();f.evaluation.submissions[0].deliverables[0].body=body;
  assert.ok(result(f).failures.includes('INVALID_SUBMISSIONS'));
 }
});
test('rejects oversized text and control characters in an evidence body',()=>{
 for(const body of ['A'.repeat(3001),'Adequate length with hidden\u0000 control']){
  const f=fixture();f.evaluation.submissions[0].deliverables[0].body=body;
  assert.ok(result(f).failures.includes('INVALID_SUBMISSIONS'));
 }
});
test('rejects evidence contact details and external links in corporate journal',()=>{
 for(const body of ['Explained details at jane@example.com','Reviewed external case https://example.com']){
  const f=fixture();f.evaluation.submissions[0].deliverables[0].body=body;
  assert.ok(result(f).failures.includes('INVALID_SUBMISSIONS'));
 }
});
test('retains legitimate reviewed and submitted deliverables with valid text and kind',()=>{
 const f=fixture();assert.deepEqual(result(f),{status:'compatible',failures:[]});
});

test('cannot coerce a forged object into a permitted evidence kind',()=>{
 const f=fixture();f.evaluation.submissions[0].deliverables[0].kind={toString:()=> 'analysis'};
 assert.ok(result(f).failures.includes('INVALID_SUBMISSIONS'));
});


test('rejects a persisted evaluation journal without any participant submission',()=>{
 const f=fixture();f.evaluation.submissions=[];
 assert.ok(result(f).failures.includes('INVALID_SUBMISSIONS'));
});
test('rejects an empty evaluation journal instead of treating it as missing evaluation',()=>{
 const f=fixture();f.evaluation={organizationId:'org_a',teamId:'team_a',assignmentId:'assignment_a',submissions:[]};
 assert.equal(result(f).status,'blocked');
});


test('review without substantive notes is rejected before interpreting human approval',()=>{
 const f=fixture();delete f.evaluation.submissions[0].review.notes;
 assert.ok(result(f).failures.includes('INVALID_REVIEW_RUBRICS'));
});
test('review with invalid notes or personal contacts is rejected',()=>{
 for(const notes of ['short','Feedback shared at https://example.com','A'.repeat(1201)]){
  const f=fixture();f.evaluation.submissions[0].review.notes=notes;
  assert.ok(result(f).failures.includes('INVALID_REVIEW_RUBRICS'));
 }
});
test('forged rubric finding without observation or recognized finding is rejected',()=>{
 for(const patch of [{observation:undefined},{finding:'certified'},{observation:'brief'},{observation:'Reach me at help@example.com'}]){
  const f=fixture();Object.assign(f.evaluation.submissions[0].review.rubricFindings[0],patch);
  assert.ok(result(f).failures.includes('INVALID_REVIEW_RUBRICS'));
 }
});
test('review learning notes must be a bounded privacy-safe array',()=>{
 for(const notes of [undefined,['too short'],['This is my employee review at jane@example.com'],Array(9).fill('Fictional development action')]){
  const f=fixture();f.evaluation.submissions[0].review.learningNotes=notes;
  assert.ok(result(f).failures.includes('INVALID_REVIEW_RUBRICS'));
 }
});
test('review development recommendations reject invented identifiers and duplicate actions',()=>{
 for(const actions of [undefined,[{activityKey:'unsafe activity',rationale:'Practice coordination consistently.'}],[{activityKey:'training_1',rationale:'too short'}],Array(9).fill({activityKey:'different_1',rationale:'Practice coordination consistently.'})]){
  const f=fixture();f.evaluation.submissions[0].review.developmentActions=actions;
  assert.ok(result(f).failures.includes('INVALID_REVIEW_RUBRICS'));
 }
});
test('duplicate training activity suggestions cannot be stored in a human review',()=>{
 const f=fixture();const actions=f.evaluation.submissions[0].review.developmentActions;
 actions.push({...actions[0]});
 assert.ok(result(f).failures.includes('INVALID_REVIEW_RUBRICS'));
});
test('complete human review with training and learning notes remains compatible',()=>{
 const f=fixture();assert.deepEqual(result(f),{status:'compatible',failures:[]});
});
test('needs_changes review also requires complete rubric content and coaching notes',()=>{
 const f=fixture();const s=f.evaluation.submissions[0];s.status='needs_changes';s.review.outcome='needs_changes';
 assert.deepEqual(result(f),{status:'compatible',failures:[]});s.review.rubricFindings[0].finding='certified';
 assert.ok(result(f).failures.includes('INVALID_REVIEW_RUBRICS'));
});
