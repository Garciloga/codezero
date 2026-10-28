import test from 'node:test';
import assert from 'node:assert/strict';
import {FIRST_CHAPTER} from '../lib/detroid/campaign.ts';
import {FIRST_CHAPTER_EVIDENCE_MAPPING as MAPPING} from '../lib/detroid/evidence-mapping.ts';
import {decisionSignals} from '../lib/detroid/decision-signals.ts';
import {reviewedCompetencyLinks} from '../lib/detroid/reviewed-competency-links.ts';
import {diagnoseCompetencyCoverage} from '../lib/detroid/competency-coverage.ts';
import {canonicalCompetencyView} from '../lib/detroid/competency-view.ts';

const NOW=new Date('2026-10-26T20:00:00.000Z');
const SCOPE={userId:'u1',organizationId:null,canRead:true};
const commands=[['request','promise'],['commitment','check'],['review','recover']].map(([node,choice],i)=>({
 requestId:'r'+i,node,choice,reason:'Analizo impacto y riesgos '+i,confidence:70,assistance:'guided',
}));
const attempt=(patch={})=>({id:'attempt-1',ownerId:'u1',organizationId:null,scenarioId:FIRST_CHAPTER.id,
 scenarioVersion:1,company:'Empresa simulada',revision:3,commands:structuredClone(commands),...patch});
const signals=()=>decisionSignals(attempt(),FIRST_CHAPTER,MAPPING,SCOPE);
const review=(signal,patch={})=>({
 candidateKey:signal.candidateKey,subjectUserId:signal.subjectUserId,organizationId:signal.organizationId,
 scenarioId:signal.scenarioId,scenarioVersion:signal.scenarioVersion,rubricVersion:signal.rubricVersion,
 reviewId:'rev1',revision:1,reviewerId:'manager1',reviewerRole:'manager',
 reviewedAt:'2026-10-26T19:00:00.000Z',disposition:'accepted_for_consideration',autonomyObserved:'guided',...patch,
});

test('A: only committed nodes, decision, justification, help, and immutable source refs',()=>{
 const rows=signals();assert.equal(rows.length,6);
 for(const row of rows){
  const cmd=commands.find(c=>c.requestId===row.sourceEventId);
  assert.equal(row.decision.choiceId,cmd.choice);
  assert.equal(row.decision.justification,cmd.reason);
  assert.equal(row.decision.helpDeclared,'guided');
  assert.equal(row.observation.observedAt,null);
  assert.equal(row.observation.autonomyObserved,null);
  assert.equal(row.observation.reviewState,'pending_human_review');
  assert.equal(row.provenance.simulated,true);
  assert.equal(row.provenance.sourceKey,row.candidateKey);
  assert.equal(row.scenarioVersion,1);
  assert.equal(row.rubricVersion,MAPPING.rubricVersion);
  for(const forbidden of ['score','certificate','validatedLevel','competency_scores'])assert.equal(Object.hasOwn(row,forbidden),false);
 }
});
test('A: incomplete attempt and revoked or cross-context access fail closed',()=>{
 assert.throws(()=>decisionSignals(attempt({commands:commands.slice(0,1)}),FIRST_CHAPTER,MAPPING,SCOPE),/ATTEMPT_NOT_FINISHED/);
 for(const bad of [{...SCOPE,canRead:false},{...SCOPE,userId:'other'},{...SCOPE,organizationId:'other'}])
  assert.throws(()=>decisionSignals(attempt(),FIRST_CHAPTER,MAPPING,bad),/FORBIDDEN/);
});
test('A: idempotent replay and case-family do not create independent observations',()=>{
 const first=signals();
 const retried=decisionSignals(attempt({commands:[...commands,commands.at(-1)]}),FIRST_CHAPTER,MAPPING,SCOPE);
 assert.deepEqual(first,retried);
 assert.equal(new Set(first.map(s=>s.independentKey)).size,1);
});
test('B: pending and rejected reviews cannot grant levels',()=>{
 const rows=signals(),pending=reviewedCompetencyLinks(rows,[],SCOPE,NOW);
 assert.ok(pending.every(l=>l.reviewState==='pending_review'&&!l.contributesToCanonicalLevel));
 const rejected=reviewedCompetencyLinks(rows,[review(rows[0],{disposition:'rejected'})],SCOPE,NOW);
 assert.equal(rejected[0].reviewState,'rejected');
 assert.equal(rejected[0].contributesToCanonicalLevel,false);
});
test('B: incompatible rubric, scenario, scope, source and future review fail closed',()=>{
 const rows=signals();
 for(const patch of [{rubricVersion:'wrong'},{scenarioVersion:3},{subjectUserId:'other'},
  {organizationId:'other'},{candidateKey:'foreign'},{reviewedAt:'2030-01-01T00:00:00.000Z'}])
  assert.throws(()=>reviewedCompetencyLinks(rows,[review(rows[0],patch)],SCOPE,NOW));
 assert.throws(()=>reviewedCompetencyLinks(rows,[],{...SCOPE,canRead:false},NOW),/FORBIDDEN/);
});
test('B: later human correction recomputes view, same revision conflict rejected',()=>{
 const rows=signals(),first=review(rows[0]),corrected=review(rows[0],{
  reviewId:'rev2',revision:2,disposition:'rejected',autonomyObserved:null,
 });
 const latest=reviewedCompetencyLinks(rows,[corrected,first],SCOPE,NOW);
 assert.equal(latest[0].reviewState,'rejected');
 assert.equal(latest[0].reviewRevision,2);
 assert.deepEqual(reviewedCompetencyLinks(rows,[first,corrected],SCOPE,NOW),latest);
 assert.throws(()=>reviewedCompetencyLinks(rows,[first,review(rows[0],{disposition:'rejected'})],SCOPE,NOW),
  /CONFLICTING_REVIEW_REVISION/);
});
test('C: absent evidence is unknown, not a negative score',()=>{
 const view=canonicalCompetencyView([],SCOPE,null,NOW);
 const coverage=diagnoseCompetencyCoverage(view,[],SCOPE);
 assert.equal(coverage.totals.noEvidence,10);
 assert.ok(coverage.competencies.every(r=>r.validatedLevel===null&&r.belowTargetOnReviewedEvidence===null));
 assert.equal(coverage.awardsCompetency,false);assert.equal(coverage.awardsCertificate,false);
});
test('C: pending decisions and accepted reviews still do not affect canonical level',()=>{
 const view=canonicalCompetencyView([],SCOPE,null,NOW),rows=signals();
 const pending=diagnoseCompetencyCoverage(view,reviewedCompetencyLinks(rows,[],SCOPE,NOW),SCOPE);
 assert.ok(pending.totals.pendingReview>0);
 const updated=diagnoseCompetencyCoverage(view,reviewedCompetencyLinks(rows,[review(rows[0])],SCOPE,NOW),SCOPE);
 assert.ok(updated.competencies.some(r=>r.awaitingCanonicalReconciliationCount===1));
 assert.ok(updated.competencies.every(r=>r.validatedLevel===null));
});
test('C: rejected corrections update review counters without artificial regression',()=>{
 const view=canonicalCompetencyView([],SCOPE,null,NOW),rows=signals();
 const updated=diagnoseCompetencyCoverage(view,reviewedCompetencyLinks(rows,[review(rows[0],{disposition:'rejected'})],SCOPE,NOW),SCOPE);
 assert.ok(updated.competencies.some(r=>r.rejectedReviewCount===1));
 assert.ok(updated.competencies.every(r=>r.belowTargetOnReviewedEvidence===null));
});
test('C: no cross-org, cross-user or stale-revocation projection',()=>{
 const view=canonicalCompetencyView([],SCOPE,null,NOW),links=reviewedCompetencyLinks(signals(),[],SCOPE,NOW);
 for(const bad of [{...SCOPE,userId:'other'},{...SCOPE,organizationId:'other'},{...SCOPE,canRead:false}])
  assert.throws(()=>diagnoseCompetencyCoverage(view,links,bad),/FORBIDDEN/);
});

test('B: academic review timestamp preserves microseconds in provenance',()=>{
 const rows=signals(),at='2026-10-26T19:00:00.123456Z';
 const links=reviewedCompetencyLinks(rows,[review(rows[0],{reviewedAt:at})],SCOPE,NOW);
 assert.equal(links[0].reviewedAt,at);
 assert.equal(links[0].reviewState,'reviewed_for_consideration');
});
test('C: pending existing academic submission does not become no evidence or score',()=>{
 const evidence=[{id:'submission-1',user_id:'u1',organization_id:null,
  activity_key:'detroid-cs-am-renewal-adoption',independent_key:'case-1',kind:'deliverable',
  competency_scores:{planning:3},assistance:'guided',review_source:'self',
  observed_at:'2026-10-25T14:00:00.000Z',critical_errors:[]}];
 const view=canonicalCompetencyView(evidence,SCOPE,null,NOW);
 const status=diagnoseCompetencyCoverage(view,[],SCOPE).competencies.find(r=>r.key==='planning');
 assert.equal(status.state,'pending_review');
 assert.equal(status.validatedLevel,null);
 assert.equal(status.belowTargetOnReviewedEvidence,null);
});
test('C: one canonical human-reviewed case is incomplete, not failed',()=>{
 const evidence=[{id:'case-1',user_id:'u1',organization_id:null,
  activity_key:'approved-training',independent_key:'family-1',kind:'exercise',
  competency_scores:{planning:2},assistance:'guided',review_source:'manager',
  observed_at:'2026-10-25T14:00:00.000Z',critical_errors:[]}];
 const view=canonicalCompetencyView(evidence,SCOPE,null,NOW);
 const row=diagnoseCompetencyCoverage(view,[],SCOPE).competencies.find(r=>r.key==='planning');
 assert.equal(row.state,'incomplete');
 assert.equal(row.canonicalEvidenceCount,1);
 assert.equal(row.validatedLevel,null);
 assert.equal(row.belowTargetOnReviewedEvidence,null);
});

test('C: three automatically assessed guided cases at level 2 are not a human-reviewed gap',()=>{
 const evidence=[0,1,2].map(i=>({
  id:'auto-'+i,user_id:'u1',organization_id:null,activity_key:'guided-practice',
  independent_key:'family-'+i,kind:'deliverable',
  competency_scores:{planning:2},assistance:'guided',review_source:'auto',
  observed_at:'2026-10-25T14:00:00.000Z',critical_errors:[],
 }));
 const view=canonicalCompetencyView(evidence,SCOPE,null,NOW);
 const canonicalRow=view.competencies.find(r=>r.key==='planning');
 assert.equal(canonicalRow.validatedLevel,2); // Legacy matrix output, not human-demonstrated mastery
 canonicalRow.requiredLevel=4;
 const coverage=diagnoseCompetencyCoverage(view,[],SCOPE);
 const row=coverage.competencies.find(r=>r.key==='planning');
 assert.equal(row.state,'incomplete');
 assert.equal(row.validatedLevel,2);
 assert.equal(row.belowTargetOnReviewedEvidence,null);
});

test('C: duplicate candidate keys cannot inflate pending-review coverage',()=>{
 const view=canonicalCompetencyView([],SCOPE,null,NOW);
 const links=reviewedCompetencyLinks(signals(),[],SCOPE,NOW);
 assert.throws(()=>diagnoseCompetencyCoverage(view,[links[0],links[0]],SCOPE),
  /INVALID_DETROID_COVERAGE_LINK/);
});
test('C: unknown competency, invalid state and credited simulation are rejected',()=>{
 const view=canonicalCompetencyView([],SCOPE,null,NOW);
 const link=reviewedCompetencyLinks(signals(),[],SCOPE,NOW)[0];
 for(const patch of [
  {competencyKey:'invented_professional_ability'},
  {reviewState:'reviewed_and_graded'},
  {contributesToCanonicalLevel:true},
  {provenance:{...link.provenance,simulated:false}},
 ])assert.throws(()=>diagnoseCompetencyCoverage(view,[{...link,...patch}],SCOPE),
   /INVALID_DETROID_COVERAGE_LINK/);
});
test('C: incomplete canonical and malformed review datasets fail closed',()=>{
 const view=canonicalCompetencyView([],SCOPE,null,NOW);
 assert.throws(()=>diagnoseCompetencyCoverage({...view,competencies:[]},[],SCOPE),
   /INVALID_CANONICAL_VIEW/);
 assert.throws(()=>diagnoseCompetencyCoverage(view,null,SCOPE),
   /INVALID_CANONICAL_VIEW/);
 assert.throws(()=>diagnoseCompetencyCoverage(view,[null],SCOPE),/FORBIDDEN/);
});

test('C: canonical source count must agree with actual evidence identifiers',()=>{
 const view=canonicalCompetencyView([],SCOPE,null,NOW);
 const row=view.competencies.find(x=>x.key==='planning');
 row.evidenceCount=3;row.sourceRefs=['e1'];
 assert.throws(()=>diagnoseCompetencyCoverage(view,[],SCOPE),/INVALID_CANONICAL_VIEW/);
});
test('C: independent cases cannot outnumber canonical evidence',()=>{
 const view=canonicalCompetencyView([],SCOPE,null,NOW);
 const row=view.competencies.find(x=>x.key==='planning');
 row.evidenceCount=1;row.independentCaseCount=2;row.sourceRefs=['e1'];
 assert.throws(()=>diagnoseCompetencyCoverage(view,[],SCOPE),/INVALID_CANONICAL_VIEW/);
});
test('C: duplicate canonical source identifiers cannot inflate coverage',()=>{
 const view=canonicalCompetencyView([],SCOPE,null,NOW);
 const row=view.competencies.find(x=>x.key==='planning');
 row.evidenceCount=2;row.independentCaseCount=1;row.sourceRefs=['e1','e1'];
 assert.throws(()=>diagnoseCompetencyCoverage(view,[],SCOPE),/INVALID_CANONICAL_VIEW/);
});
test('C: level three without documented human-review time is invalid',()=>{
 const view=canonicalCompetencyView([],SCOPE,null,NOW);
 const row=view.competencies.find(x=>x.key==='planning');
 row.validatedLevel=3;row.evidenceCount=3;row.independentCaseCount=3;
 row.sourceRefs=['e1','e2','e3'];row.lastReviewedAt=null;
 assert.throws(()=>diagnoseCompetencyCoverage(view,[],SCOPE),/INVALID_CANONICAL_VIEW/);
});
test('C: competency name must correspond to canonical matrix',()=>{
 const view=canonicalCompetencyView([],SCOPE,null,NOW);
 view.competencies.find(x=>x.key==='planning').name='Fictional capability';
 assert.throws(()=>diagnoseCompetencyCoverage(view,[],SCOPE),/INVALID_CANONICAL_VIEW/);
});

test('C: reviewed consideration without signed human metadata is rejected',()=>{
 const view=canonicalCompetencyView([],SCOPE,null,NOW);
 const pending=reviewedCompetencyLinks(signals(),[],SCOPE,NOW)[0];
 const forged={...pending,reviewState:'reviewed_for_consideration'};
 assert.throws(()=>diagnoseCompetencyCoverage(view,[forged],SCOPE),
  /INVALID_DETROID_COVERAGE_LINK/);
});
test('C: pending simulated links cannot smuggle a human review ID',()=>{
 const view=canonicalCompetencyView([],SCOPE,null,NOW);
 const pending=reviewedCompetencyLinks(signals(),[],SCOPE,NOW)[0];
 assert.throws(()=>diagnoseCompetencyCoverage(view,[{...pending,reviewId:'fake'}],SCOPE),
  /INVALID_DETROID_COVERAGE_LINK/);
});
test('C: reviewed timestamp cannot exceed the canonical read barrier',()=>{
 const view=canonicalCompetencyView([],SCOPE,null,NOW);
 const pending=reviewedCompetencyLinks(signals(),[],SCOPE,NOW)[0];
 const forged={...pending,reviewState:'rejected',reviewId:'rev1',reviewRevision:1,
  reviewedAt:'2026-10-26T20:01:00.000Z'};
 assert.throws(()=>diagnoseCompetencyCoverage(view,[forged],SCOPE),
  /INVALID_DETROID_COVERAGE_LINK/);
});
test('C: non-simulation provenance cannot impersonate Detroid decisions',()=>{
 const view=canonicalCompetencyView([],SCOPE,null,NOW);
 const pending=reviewedCompetencyLinks(signals(),[],SCOPE,NOW)[0];
 const forged={...pending,provenance:{...pending.provenance,sourceType:'academic_credit'}};
 assert.throws(()=>diagnoseCompetencyCoverage(view,[forged],SCOPE),
  /INVALID_DETROID_COVERAGE_LINK/);
});

test('A-C: private signals, reviews and coverage reject truthy string read grants',()=>{
 const forbidden={...SCOPE,canRead:'true'};
 assert.throws(()=>decisionSignals(attempt(),FIRST_CHAPTER,MAPPING,forbidden),/FORBIDDEN/);
 assert.throws(()=>reviewedCompetencyLinks(signals(),[],forbidden,NOW),/FORBIDDEN/);
 const view=canonicalCompetencyView([],SCOPE,null,NOW);
 assert.throws(()=>diagnoseCompetencyCoverage(view,[],forbidden),/FORBIDDEN/);
});

test('C: impossible canonical validation levels and objectives are rejected',()=>{
 const view=canonicalCompetencyView([],SCOPE,null,NOW);
 const row=view.competencies.find(x=>x.key==='planning');
 for(const level of [7,-1,2.5,'3']){
   row.validatedLevel=level;
   assert.throws(()=>diagnoseCompetencyCoverage(view,[],SCOPE),/INVALID_CANONICAL_VIEW/);
 }
 row.validatedLevel=null;
 for(const requiredLevel of [99,-1,1.5,'4']){
   row.requiredLevel=requiredLevel;
   assert.throws(()=>diagnoseCompetencyCoverage(view,[],SCOPE),/INVALID_CANONICAL_VIEW/);
 }
});
test('C: invented canonical coverage states cannot silently become missing evidence',()=>{
 const view=canonicalCompetencyView([],SCOPE,null,NOW);
 const row=view.competencies.find(x=>x.key==='planning');
 row.coverageState='automatically_certified';
 assert.throws(()=>diagnoseCompetencyCoverage(view,[],SCOPE),/INVALID_CANONICAL_VIEW/);
});
test('C: canonical status must agree with whether a level is actually validated',()=>{
 const view=canonicalCompetencyView([],SCOPE,null,NOW);
 const row=view.competencies.find(x=>x.key==='planning');
 row.coverageState='sufficient';
 assert.throws(()=>diagnoseCompetencyCoverage(view,[],SCOPE),/INVALID_CANONICAL_VIEW/);
 row.validatedLevel=1;
 row.coverageState='pending_review';
 assert.throws(()=>diagnoseCompetencyCoverage(view,[],SCOPE),/INVALID_CANONICAL_VIEW/);
 row.coverageState='sufficient';
 row.evidenceCount=1;row.independentCaseCount=1;row.sourceRefs=['e1'];
 assert.equal(diagnoseCompetencyCoverage(view,[],SCOPE).competencies.find(x=>x.key==='planning').state,'incomplete');
});

test('B: conflicting superseded human review cannot hide behind newer revision',()=>{
 const row=signals()[0],first=review(row),
  amended=review(row,{reviewId:'rev2',revision:2,
   reviewedAt:'2026-10-26T19:30:00.000Z'}),
  forged=review(row,{disposition:'rejected'});
 for(const sequence of [[amended,first,forged],[first,amended,forged],
   [forged,amended,first]])
  assert.throws(()=>reviewedCompetencyLinks([row],sequence,SCOPE,NOW),
    /CONFLICTING_REVIEW_REVISION/);
});
test('B: human review chronology must increase or remain equal by revision',()=>{
 const row=signals()[0],first=review(row,{
   reviewedAt:'2026-10-26T19:40:00.000Z'}),
  later=review(row,{reviewId:'rev2',revision:2,
   reviewedAt:'2026-10-26T19:20:00.000Z'});
 for(const sequence of [[first,later],[later,first]])
  assert.throws(()=>reviewedCompetencyLinks([row],sequence,SCOPE,NOW),
    /INCONSISTENT_REVIEW_CHRONOLOGY/);
 later.reviewedAt=first.reviewedAt;
 assert.equal(reviewedCompetencyLinks([row],[later,first],SCOPE,NOW)[0].reviewRevision,2);
});

test('B: forged simulated origin cannot enter a human-review link',()=>{
 const signal=signals()[0];
 for(const provenance of [
  {...signal.provenance,sourceType:'academic_credit'},
  {...signal.provenance,simulated:false},
  {...signal.provenance,sourceKey:'different-candidate'},
  null,
 ]){
  assert.throws(()=>reviewedCompetencyLinks([{...signal,provenance}],[],SCOPE,NOW),
   /INVALID_DECISION_SIGNALS/);
 }
});
test('B: blank source identifiers and scenario version fail before review projection',()=>{
 const signal=signals()[0];
 for(const patch of [
  {candidateKey:'',provenance:{...signal.provenance,sourceKey:''}},
  {independentKey:' '},{attemptId:''},{sourceEventId:' '},
  {nodeId:''},{scenarioId:' '},{criterionKey:''},
  {rubricVersion:''},{scenarioVersion:0},{scenarioVersion:1.5},
 ]){
  assert.throws(()=>reviewedCompetencyLinks([{...signal,...patch}],[],SCOPE,NOW),
   /INVALID_DECISION_SIGNALS/);
 }
});
test('B: unavailable review and signal datasets do not create authorized links',()=>{
 assert.throws(()=>reviewedCompetencyLinks(null,[],SCOPE,NOW),/INVALID_REVIEW_SNAPSHOT/);
 assert.throws(()=>reviewedCompetencyLinks([],null,SCOPE,NOW),/INVALID_REVIEW_SNAPSHOT/);
});

test('B: review chronology retains microsecond ordering within a millisecond',()=>{
 const signal=signals()[0],first=review(signal,{
   reviewedAt:'2026-10-26T19:00:00.123900Z'}),
  reversed=review(signal,{reviewId:'rev2',revision:2,
   reviewedAt:'2026-10-26T19:00:00.123100Z'});
 assert.throws(()=>reviewedCompetencyLinks([signal],[reversed,first],SCOPE,NOW),
   /INCONSISTENT_REVIEW_CHRONOLOGY/);
 reversed.reviewedAt='2026-10-26T19:00:00.123901Z';
 assert.equal(reviewedCompetencyLinks([signal],[reversed,first],SCOPE,NOW)[0].reviewRevision,2);
});
test('B: microsecond review after the current authorization read is future-dated',()=>{
 const signal=signals()[0],at=new Date('2026-10-26T20:00:00.000Z');
 assert.throws(()=>reviewedCompetencyLinks([signal],[review(signal,{
  reviewedAt:'2026-10-26T20:00:00.000001Z'})],SCOPE,at),/INVALID_HUMAN_REVIEW/);
 assert.equal(reviewedCompetencyLinks([signal],[review(signal,{
  reviewedAt:'2026-10-26T20:00:00.000000Z'})],SCOPE,at)[0].reviewRevision,1);
});

test('C: microsecond-future reviews are rejected relative to canonical read barrier',()=>{
 const view=canonicalCompetencyView([],SCOPE,null,NOW);
 const original=reviewedCompetencyLinks(signals(),[],SCOPE,NOW)[0];
 const link={...original,reviewState:'rejected',reviewId:'rev1',reviewRevision:1,
  reviewedAt:'2026-10-26T20:00:00.000001Z'};
 assert.throws(()=>diagnoseCompetencyCoverage(view,[link],SCOPE),
  /INVALID_DETROID_COVERAGE_LINK/);
});
test('C: canonical human-review timestamp cannot exceed read barrier by a microsecond',()=>{
 const view=canonicalCompetencyView([],SCOPE,null,NOW);
 const row=view.competencies.find(r=>r.key==='planning');
 Object.assign(row,{validatedLevel:3,coverageState:'sufficient',
  independentCaseCount:3,evidenceCount:3,sourceRefs:['a','b','c'],
  lastReviewedAt:'2026-10-26T20:00:00.000001Z'});
 assert.throws(()=>diagnoseCompetencyCoverage(view,[],SCOPE),
  /INVALID_CANONICAL_VIEW/);
});
