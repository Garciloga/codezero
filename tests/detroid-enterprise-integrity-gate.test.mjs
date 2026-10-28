import test from 'node:test';
import assert from 'node:assert/strict';
import {verifyCorporateIntegrity} from '../lib/detroid/enterprise/integrity-gate.ts';
import {inspectCorporateLineage} from '../lib/detroid/enterprise/lineage-preflight.ts';
import {editorialHash} from '../lib/detroid/enterprise/versioning.ts';

function fixture(){
 const scenario={id:'case_a',version:1,start:'start',initial:{trust:50},nodes:[
  {id:'start',title:'Fictitious launch',choices:[{id:'proceed',label:'Proceed',next:'end',delta:{trust:1}}]},
  {id:'end',title:'Fictitious closure',terminal:true,choices:[]} ]};
 const content={organizationId:'org_a',teamId:'team_a',id:'case_a',version:1,scenario,
  actors:[{id:'lead'},{id:'analyst'}],rubrics:[{id:'r1',requiresHumanReview:true}],bindings:{nodeActors:{start:['lead']}}};
 const digest=editorialHash(content);
 const editorial={version:1,state:'published',content,contentHash:digest,publishedAt:'2026-10-27T20:00:00Z',review:{decision:'approve',privacyReviewed:true}};
 const command={requestId:'decision_1',node:'start',choice:'proceed',reason:'This is a sufficiently long fictional explanation.',confidence:75,assistance:'independent'};
 const assignment={organizationId:'org_a',teamId:'team_a',assignmentId:'assignment_a',scenarioId:'case_a',scenarioVersion:1,scenarioHash:digest,
  revision:4,status:'closed',seats:[{userId:'member_1',fictionalActorId:'lead'},{userId:'member_2',fictionalActorId:'analyst'}],decisions:[{userId:'member_1',command}],audit:[
   {sequence:1,action:'create',actorId:'admin_1',requestId:'create_1',scenarioVersion:1,at:'2026-10-27T20:05:00.000Z'},
   {sequence:2,action:'activate',actorId:'admin_1',requestId:'activate_1',scenarioVersion:1,at:'2026-10-27T20:10:00.000Z'},
   {sequence:3,action:'decide',actorId:'member_1',requestId:'decision_1',scenarioVersion:1,at:'2026-10-27T20:20:00.000Z'},
   {sequence:4,action:'close',actorId:'admin_1',requestId:'close_1',scenarioVersion:1,at:'2026-10-27T20:25:00.000Z'}]};
 const evaluation={organizationId:'org_a',teamId:'team_a',assignmentId:'assignment_a',revision:2,
 audit:[{sequence:1,requestId:'eval_1',actorId:'member_1',action:'submit',participantId:'member_1',reviewOutcome:null,at:'2026-10-27T20:30:00.000Z'},{sequence:2,requestId:'review_1',actorId:'reviewer_1',action:'review',participantId:'member_1',reviewOutcome:'reviewed',at:'2026-10-27T20:40:00.000Z'}],
 submissions:[{participantId:'member_1',revision:2,status:'reviewed',submittedAt:'2026-10-27T20:30:00.000Z',deliverables:[{id:'evidence_1',kind:'analysis',body:'A fictional explanation of the decision with supporting context.',decisionSequences:[1]}],review:{outcome:'reviewed',reviewerId:'reviewer_1',reviewedAt:'2026-10-27T20:40:00.000Z',notes:'Fictional review findings after human discussion.',rubricFindings:[{rubricId:'r1',finding:'supported',observation:'The fictional decision supports the required rationale.'}],learningNotes:['Improve fictional follow-up communication.'],developmentActions:[{activityKey:'training_1',rationale:'Practice decision handoffs carefully.'}]}}]};
 return {editorial,assignment,evaluation};
}
const errors=x=>verifyCorporateIntegrity(x).failures;
test('accepts structurally and cryptographically consistent closed journal',()=>assert.deepEqual(verifyCorporateIntegrity(fixture()),{status:'compatible',failures:[]}));
test('rejects a forged shared hash after editing scenario content',()=>{const x=fixture();x.editorial.content.scenario.nodes[0].title='Tampered';assert.ok(errors(x).includes('INVALID_HASH'));});
test('rejects an attacker who writes the same fabricated hash to both journals',()=>{const x=fixture();x.editorial.contentHash='f'.repeat(64);x.assignment.scenarioHash='f'.repeat(64);assert.ok(errors(x).includes('INVALID_HASH'));});
test('rejects an invalid transition even with a newly calculated hash',()=>{const x=fixture();x.assignment.decisions[0].command.choice='nonexistent';assert.ok(errors(x).includes('INVALID_GRAPH'));});
test('rejects cycles in a modified scenario even after matching hashes',()=>{const x=fixture();x.editorial.content.scenario.nodes[0].choices[0].next='start';x.editorial.contentHash=editorialHash(x.editorial.content);x.assignment.scenarioHash=x.editorial.contentHash;assert.ok(errors(x).includes('INVALID_GRAPH'));});
test('rejects role-not-authorized despite valid replay',()=>{const x=fixture();x.editorial.content.bindings.nodeActors.start=['analyst'];x.editorial.contentHash=editorialHash(x.editorial.content);x.assignment.scenarioHash=x.editorial.contentHash;assert.ok(errors(x).includes('INVALID_DECISION_ROLE'));});
test('rejects closed assignment before graph terminal',()=>{const x=fixture();x.assignment.decisions=[];x.assignment.audit=x.assignment.audit.filter(e=>e.action!=='decide').map((e,i)=>({...e,sequence:i+1}));x.assignment.revision=3;x.evaluation=null;assert.ok(errors(x).includes('INVALID_CLOSURE'));});
test('premature closure with a dangling deliverable is blocked at lineage before replay',()=>{const x=fixture();x.assignment.decisions=[];x.assignment.audit=x.assignment.audit.filter(e=>e.action!=='decide').map((e,i)=>({...e,sequence:i+1}));x.assignment.revision=3;assert.deepEqual(inspectCorporateLineage(x).failures,['INVALID_SUBMISSIONS']);assert.deepEqual(verifyCorporateIntegrity(x),{status:'blocked',failures:['INVALID_LINKS']});});
test('rejects missing audit entries',()=>{const x=fixture();x.assignment.audit.pop();assert.ok(errors(x).includes('INVALID_TEAM_AUDIT'));});
test('rejects out-of-order audit sequence',()=>{const x=fixture();x.assignment.audit[2].sequence=9;assert.ok(errors(x).includes('INVALID_TEAM_AUDIT'));});
test('rejects decisions attributed to a different actor in the audit',()=>{const x=fixture();x.assignment.audit[2].actorId='member_2';assert.ok(errors(x).includes('INVALID_TEAM_AUDIT'));});
test('rejects a close audit before the final decision',()=>{const x=fixture();[x.assignment.audit[2],x.assignment.audit[3]]=[{...x.assignment.audit[3],sequence:3},{...x.assignment.audit[2],sequence:4}];assert.ok(errors(x).includes('INVALID_TEAM_AUDIT'));});
test('accepts a pending scenario before activation without decisions',()=>{const x=fixture();x.assignment.status='pending';x.assignment.decisions=[];x.assignment.audit=[x.assignment.audit[0]];x.assignment.revision=1;delete x.evaluation;assert.equal(verifyCorporateIntegrity(x).status,'compatible');});
test('rejects an evaluation journal with a forged aggregate revision',()=>{const x=fixture();x.evaluation.revision=100;assert.ok(errors(x).includes('INVALID_EVALUATION_AUDIT'));});
test('rejects an evaluation whose own submission revision was corrupted',()=>{const x=fixture();x.evaluation.submissions[0].revision=0;assert.ok(errors(x).includes('INVALID_EVALUATION_AUDIT'));});
test('rejects a wrong organization on joined assignment',()=>{const x=fixture();x.assignment.organizationId='org_b';assert.deepEqual(errors(x),['INVALID_LINKS']);});
test('generic error response never exposes participant identifiers or essay content',()=>{const x=fixture();x.assignment.decisions[0].command.choice='invalid';const serialized=JSON.stringify(verifyCorporateIntegrity(x));for(const secret of ['member_1','This is a sufficiently long','org_a'])assert.ok(!serialized.includes(secret));});

test('rejects duplicate activation in the team audit',()=>{const x=fixture();x.assignment.audit.splice(2,0,{sequence:3,action:'activate',actorId:'admin_1',requestId:'activate_2'});x.assignment.audit.forEach((a,i)=>a.sequence=i+1);x.assignment.revision++;assert.ok(errors(x).includes('INVALID_TEAM_AUDIT'));});
test('rejects duplicate request IDs even when audit events are otherwise aligned',()=>{const x=fixture();x.assignment.audit[3].requestId='create_1';assert.ok(errors(x).includes('INVALID_TEAM_AUDIT'));});
test('rejects unexpected actions in team audit',()=>{const x=fixture();x.assignment.audit[1].action='publish';assert.ok(errors(x).includes('INVALID_TEAM_AUDIT'));});
test('rejects invalid or missing action in evaluation audit',()=>{const x=fixture();x.evaluation.audit[0].action='publish';assert.ok(errors(x).includes('INVALID_EVALUATION_AUDIT'));});
test('rejects duplicate evaluation audit request identifiers',()=>{const x=fixture();x.evaluation.audit[1].requestId='eval_1';assert.ok(errors(x).includes('INVALID_EVALUATION_AUDIT'));});

test('rejects a review audit before an actual submission',()=>{const x=fixture();x.evaluation.audit[0].action='review';assert.ok(errors(x).includes('INVALID_EVALUATION_AUDIT'));});
test('rejects a submit audit attributed to the wrong participant',()=>{const x=fixture();x.evaluation.audit[0].actorId='reviewer_1';assert.ok(errors(x).includes('INVALID_EVALUATION_AUDIT'));});
test('rejects a review audit attributed to a different reviewer',()=>{const x=fixture();x.evaluation.audit[1].actorId='impostor';assert.ok(errors(x).includes('INVALID_EVALUATION_AUDIT'));});
test('rejects an invalid needs_changes outcome paired with a completed review',()=>{const x=fixture();x.evaluation.submissions[0].status='needs_changes';assert.deepEqual(inspectCorporateLineage(x).failures,['INVALID_REVIEW_RUBRICS']);assert.deepEqual(verifyCorporateIntegrity(x),{status:'blocked',failures:['INVALID_LINKS']});});
test('rejects a submission revision inconsistent with its audit history',()=>{const x=fixture();x.evaluation.submissions[0].revision=1;assert.ok(errors(x).includes('INVALID_EVALUATION_AUDIT'));});
test('rejects audit events for a participant with no submission',()=>{const x=fixture();x.evaluation.audit.push({sequence:3,requestId:'orphan_1',actorId:'member_2',action:'submit',participantId:'member_2'});x.evaluation.revision=3;assert.ok(errors(x).includes('INVALID_EVALUATION_AUDIT'));});
test('accepts a legitimate request-changes then resubmit-review cycle',()=>{const x=fixture();x.evaluation.audit[1].reviewOutcome='needs_changes';x.evaluation.audit.push({sequence:3,requestId:'resubmit_1',actorId:'member_1',action:'submit',participantId:'member_1',reviewOutcome:null,at:'2026-10-27T20:50:00.000Z'},{sequence:4,requestId:'rereview_1',actorId:'reviewer_2',action:'review',participantId:'member_1',reviewOutcome:'reviewed',at:'2026-10-27T21:00:00.000Z'});x.evaluation.revision=4;x.evaluation.submissions[0].revision=4;x.evaluation.submissions[0].review.reviewerId='reviewer_2';x.evaluation.submissions[0].submittedAt='2026-10-27T20:50:00.000Z';x.evaluation.submissions[0].review.reviewedAt='2026-10-27T21:00:00.000Z';assert.equal(verifyCorporateIntegrity(x).status,'compatible');});
test('accepts a correction resubmitted but still awaiting a new review',()=>{const x=fixture();x.evaluation.audit[1].reviewOutcome='needs_changes';x.evaluation.audit.push({sequence:3,requestId:'resubmit_1',actorId:'member_1',action:'submit',participantId:'member_1',reviewOutcome:null,at:'2026-10-27T20:50:00.000Z'});x.evaluation.revision=3;x.evaluation.submissions[0].revision=3;x.evaluation.submissions[0].status='submitted';x.evaluation.submissions[0].review=null;x.evaluation.submissions[0].submittedAt='2026-10-27T20:50:00.000Z';assert.equal(verifyCorporateIntegrity(x).status,'compatible');});
test('rejects two consecutive submissions without intervening review',()=>{const x=fixture();x.evaluation.audit[1].action='submit';assert.ok(errors(x).includes('INVALID_EVALUATION_AUDIT'));});

test('rejects an accepted review being followed by an illicit resubmission',()=>{const x=fixture();x.evaluation.audit.push({sequence:3,requestId:'r3',actorId:'member_1',action:'submit',participantId:'member_1',reviewOutcome:null},{sequence:4,requestId:'r4',actorId:'reviewer_1',action:'review',participantId:'member_1',reviewOutcome:'reviewed'});x.evaluation.revision=4;x.evaluation.submissions[0].revision=4;assert.ok(errors(x).includes('INVALID_EVALUATION_AUDIT'));});
test('rejects an unrecorded outcome for a historical review',()=>{const x=fixture();delete x.evaluation.audit[1].reviewOutcome;assert.ok(errors(x).includes('INVALID_EVALUATION_AUDIT'));});
test('rejects a submitted event with a fraudulent review outcome',()=>{const x=fixture();x.evaluation.audit[0].reviewOutcome='reviewed';assert.ok(errors(x).includes('INVALID_EVALUATION_AUDIT'));});
test('rejects disagreement between the final review and its audit outcome',()=>{const x=fixture();x.evaluation.audit[1].reviewOutcome='needs_changes';assert.ok(errors(x).includes('INVALID_EVALUATION_AUDIT'));});


test('rejects an unstaffed alternative branch despite a completed main route',()=>{
 const x=fixture();
 x.editorial.content.scenario.nodes[0].choices.push({id:'alternate',label:'Investigate',next:'extra',delta:{}});
 x.editorial.content.scenario.nodes.splice(1,0,{id:'extra',title:'Extra branch',choices:[{id:'finish',label:'Conclude',next:'end',delta:{}}]});
 x.editorial.contentHash=editorialHash(x.editorial.content);
 x.assignment.scenarioHash=x.editorial.contentHash;
 assert.ok(errors(x).includes('INVALID_TEAM_COVERAGE'));
});
test('allows an alternative branch when its fictional actor is assigned',()=>{
 const x=fixture();
 x.editorial.content.scenario.nodes[0].choices.push({id:'alternate',label:'Investigate',next:'extra',delta:{}});
 x.editorial.content.scenario.nodes.splice(1,0,{id:'extra',title:'Extra branch',choices:[{id:'finish',label:'Conclude',next:'end',delta:{}}]});
 x.editorial.content.bindings.nodeActors.extra=['analyst'];
 x.editorial.contentHash=editorialHash(x.editorial.content);
 x.assignment.scenarioHash=x.editorial.contentHash;
 assert.equal(verifyCorporateIntegrity(x).status,'compatible');
});
test('rejects an uncovered future node even before assignment activation',()=>{
 const x=fixture();
 x.editorial.content.scenario.nodes[0].choices.push({id:'alternate',label:'Investigate',next:'extra',delta:{}});
 x.editorial.content.scenario.nodes.splice(1,0,{id:'extra',title:'Extra branch',choices:[{id:'finish',label:'Conclude',next:'end',delta:{}}]});
 x.editorial.contentHash=editorialHash(x.editorial.content);x.assignment.scenarioHash=x.editorial.contentHash;
 x.assignment.status='pending';x.assignment.decisions=[];x.assignment.revision=1;
 x.assignment.audit=x.assignment.audit.slice(0,1);delete x.evaluation;
 assert.ok(errors(x).includes('INVALID_TEAM_COVERAGE'));
});


test('rejects a team audit event points to a mismatched scenario version',()=>{
 const x=fixture();x.assignment.audit[2].scenarioVersion=999;
 assert.ok(errors(x).includes('INVALID_TEAM_AUDIT'));
});
test('rejects a team audit event missing its scenario version',()=>{
 const x=fixture();delete x.assignment.audit[1].scenarioVersion;
 assert.ok(errors(x).includes('INVALID_TEAM_AUDIT'));
});


test('rejects a team creation timestamp predating publication',()=>{
 const x=fixture();x.assignment.audit[0].at='2026-10-27T19:00:00.000Z';
 assert.ok(errors(x).includes('INVALID_TEAM_AUDIT'));
});
test('rejects close timestamp older than the team decision',()=>{
 const x=fixture();x.assignment.audit[3].at='2026-10-27T20:19:00.000Z';
 assert.ok(errors(x).includes('INVALID_TEAM_AUDIT'));
});
test('rejects a human submission timed before assignment closure',()=>{
 const x=fixture();x.evaluation.audit[0].at='2026-10-27T20:22:00.000Z';
 assert.ok(errors(x).includes('INVALID_EVALUATION_AUDIT'));
});
test('rejects human review timestamp older than the evidence submission',()=>{
 const x=fixture();x.evaluation.audit[1].at='2026-10-27T20:29:00.000Z';
 assert.ok(errors(x).includes('INVALID_EVALUATION_AUDIT'));
});
test('rejects missing or invalid calendar timestamps',()=>{
 const a=fixture();delete a.assignment.audit[1].at;
 assert.ok(errors(a).includes('INVALID_TEAM_AUDIT'));
 const b=fixture();b.evaluation.audit[0].at='2026-02-30T10:00:00Z';
 assert.ok(errors(b).includes('INVALID_EVALUATION_AUDIT'));
});
test('permits equal time instants across events from a frozen test clock',()=>{
 const x=fixture();const at='2026-10-27T20:20:00.000Z';
 x.assignment.audit.forEach(event=>{event.at=at});
 x.evaluation.audit.forEach(event=>{event.at=at});
 x.evaluation.submissions[0].submittedAt=at;
 x.evaluation.submissions[0].review.reviewedAt=at;
 assert.deepEqual(verifyCorporateIntegrity(x),{status:'compatible',failures:[]});
});


test('rejects forged latest delivery timestamp despite a valid audit chain',()=>{
 const x=fixture();
 x.evaluation.submissions[0].submittedAt='2026-10-27T20:01:00.000Z';
 assert.ok(errors(x).includes('INVALID_EVALUATION_AUDIT'));
});
test('rejects forged human review timestamp despite valid event order',()=>{
 const x=fixture();
 x.evaluation.submissions[0].review.reviewedAt='2026-10-27T20:02:00.000Z';
 assert.ok(errors(x).includes('INVALID_EVALUATION_AUDIT'));
});
test('rejects omitted delivery and reviewer timestamps',()=>{
 const a=fixture();delete a.evaluation.submissions[0].submittedAt;
 assert.ok(errors(a).includes('INVALID_EVALUATION_AUDIT'));
 const b=fixture();delete b.evaluation.submissions[0].review.reviewedAt;
 assert.ok(errors(b).includes('INVALID_EVALUATION_AUDIT'));
});
