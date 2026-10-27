import test from 'node:test';
import assert from 'node:assert/strict';
import {DEFAULT_JOB_PROFILES} from '../lib/competency-matrix.ts';
import {canonicalCompetencyView} from '../lib/detroid/competency-view.ts';
import {recommendLearning,recommendationSignals,itemExclusion,learningNeeds,MAX_RECOMMENDATIONS} from '../lib/learning-recommendations.ts';
import {recommendationCatalog} from '../lib/learning-recommendation-catalog.ts';
import {DRAFT_COURSES} from '../lib/draft-course-assignment-policy.ts';
import {passportStatus,passportTimeline,passportEvolution,passportClaim,passportCases,passportDetroidExperiences,evidenceStage} from '../lib/professional-passport.ts';
import {FIRST_CHAPTER} from '../lib/detroid/campaign.ts';
import {FIRST_CHAPTER_EVIDENCE_MAPPING as MAPPING} from '../lib/detroid/evidence-mapping.ts';
import {proposeDecisionEvidence} from '../lib/detroid/evidence-candidates.ts';

const now=new Date('2026-10-26T12:00:00Z'),scope={userId:'u',organizationId:'o'};
const row=(id,patch={})=>({id,user_id:'u',organization_id:'o',activity_key:id,independent_key:id,kind:'deliverable',competency_scores:{communication:3},assistance:'independent',review_source:'manager',observed_at:'2026-10-01T12:00:00Z',critical_errors:[],...patch});
const profile=DEFAULT_JOB_PROFILES.find(p=>p.position_key==='customer_success');
const gates={roleTrainingEnabled:true,customerSuccessEntitled:true,organizationId:'o',now,academyCoursesActive:false};
const input=(rows=[],patch={})=>({view:canonicalCompetencyView(rows,scope,profile,now),catalog:recommendationCatalog(gates),...recommendationSignals(rows),
 assignedActivityKeys:[],planGoals:[],controls:[],locale:'es',now,...patch});

test('G2 recommends at most three explained, deterministic, non-assigning items',()=>{
 const a=recommendLearning(input()),b=recommendLearning(input());
 assert.deepEqual(a,b);assert.ok(a.recommendations.length>0&&a.recommendations.length<=MAX_RECOMMENDATIONS);
 assert.equal(a.isAssignment,false);assert.equal(a.changesLevels,false);
 for(const r of a.recommendations){assert.ok(r.reasonCodes.length);assert.equal(r.state,'proposed');assert.ok(r.canDismiss&&r.canSnooze);assert.ok(r.href.startsWith('/role-training?organization_id=o'));}
 assert.equal(new Set(a.recommendations.map(r=>r.targetCompetency)).size,a.recommendations.length,'one per competency: no contradictory advice');
 assert.equal(new Set(a.recommendations.map(r=>r.activityKey)).size,a.recommendations.length);
});
test('G2 unpublished draft courses (PR #263) and disabled catalogs are never recommended',()=>{
 const cat=recommendationCatalog(gates);
 assert.equal(cat.filter(i=>i.activityKey.startsWith('draft-course:')).length,DRAFT_COURSES.length);
 const result=recommendLearning(input());
 assert.ok(result.recommendations.every(r=>!r.activityKey.startsWith('draft-course:')));
 assert.equal(result.excluded.filter(e=>e.activityKey.startsWith('draft-course:')&&e.reason==='not_published').length,19);
 const off=recommendLearning(input([],{catalog:recommendationCatalog({...gates,roleTrainingEnabled:false})}));
 assert.equal(off.recommendations.length,0);
 const future=recommendationCatalog({...gates,now:new Date('2026-01-01T00:00:00Z')}).filter(i=>i.activityKey.startsWith('weekly-'));
 assert.ok(future.every(i=>i.status==='draft'));
});
test('G2 Academy courses published by #266 still need an assignment and are never recommended',()=>{
 const cat=recommendationCatalog({...gates,academyCoursesActive:true});
 const academy=cat.filter(i=>i.activityKey.startsWith('draft-course:'));
 assert.equal(academy.length,19);assert.ok(academy.every(i=>i.status==='published'&&i.requiresAssignment&&i.competencies.length>=1));
 const r=recommendLearning(input([],{catalog:cat}));
 assert.equal(r.excluded.filter(e=>e.activityKey.startsWith('draft-course:')&&e.reason==='requires_assignment').length,19);
 assert.ok(r.recommendations.every(x=>!x.activityKey.startsWith('draft-course:')));
});
test('G2 commercial restrictions: without entitlement only the common trunk is eligible',()=>{
 const cat=recommendationCatalog({...gates,customerSuccessEntitled:false});
 const result=recommendLearning(input([],{catalog:cat}));
 const common=new Set(cat.filter(i=>i.entitled).map(i=>i.activityKey));
 assert.ok(result.recommendations.every(r=>common.has(r.activityKey)));
});
test('G2 completed, assigned, pending-review, dismissed and snoozed items are excluded',()=>{
 const base=recommendLearning(input()).recommendations[0];
 const item=recommendationCatalog(gates).find(i=>i.activityKey===base.activityKey);
 const ex=(patch)=>itemExclusion(item,input([],patch));
 assert.equal(ex({completed:[{activityKey:item.activityKey,completedAt:'2026-10-01T00:00:00Z',humanReviewed:true}]}),'already_completed');
 assert.equal(ex({assignedActivityKeys:[item.activityKey]}),'already_assigned');
 assert.equal(ex({pendingReviewActivityKeys:[item.activityKey]}),'awaiting_review');
 assert.equal(ex({controls:[{activityKey:item.activityKey,state:'dismissed'}]}),'dismissed');
 assert.equal(ex({controls:[{activityKey:item.activityKey,state:'snoozed',until:'2026-11-01T00:00:00Z'}]}),'snoozed');
 assert.equal(ex({controls:[{activityKey:item.activityKey,state:'snoozed',until:'2026-10-01T00:00:00Z'}]}),null,'expired snooze');
 const dismissed=recommendLearning(input([],{controls:[{activityKey:base.activityKey,state:'dismissed'}]}));
 assert.ok(!dismissed.recommendations.some(r=>r.activityKey===base.activityKey));
});
test('G2 pending human review suppresses more practice for that competency',()=>{
 const rows=['a','b','c'].map(id=>row(id,{review_source:'self',activity_key:'cs-decision-evidence-v2',independent_key:'p'+id}));
 const result=recommendLearning(input(rows));
 assert.ok(result.suppressed.some(s=>s.key==='communication'&&s.reason==='awaiting_human_review'));
 assert.ok(result.recommendations.every(r=>r.targetCompetency!=='communication'));
});
test('G2 accepted plan goal takes priority; met targets are not reinforced',()=>{
 const goal=recommendLearning(input([],{planGoals:[{key:'technical',target:2,baseline:0,activity:'x'}]}));
 assert.equal(goal.recommendations[0].targetCompetency,'technical');assert.deepEqual(goal.recommendations[0].reasonCodes,['accepted_plan_goal']);
 const met=recommendLearning(input(['a','b','c'].map(id=>row(id))));
 assert.ok(met.suppressed.some(s=>s.key==='communication'&&s.reason==='target_met'));
});
test('G2 observed reviewed gap recommends non-exercise practice with low uncertainty',()=>{
 const rows=['a','b','c'].map(id=>row(id,{competency_scores:{diagnosis:2},assistance:'guided'}));
 const {needs}=learningNeeds(input(rows));
 assert.equal(needs.find(n=>n.key==='diagnosis').reason,'observed_gap_after_review');
 // Roadmap E2.2 order: insufficient evidence for other targets comes first.
 assert.ok(needs.findIndex(n=>n.key==='diagnosis')>needs.findIndex(n=>n.reason==='insufficient_evidence_for_target'));
 const item=(activityKey,kind)=>({activityKey,title:activityKey,href:'/role-training?activity='+activityKey,competencies:['diagnosis'],kind,level:2,status:'published',entitled:true,locales:['es'],reevaluationOf:null});
 const r=recommendLearning(input(rows,{catalog:[item('diag-exercise','exercise'),item('diag-deliverable','deliverable')]})).recommendations;
 assert.equal(r.length,1);assert.equal(r[0].activityKey,'diag-deliverable');assert.deepEqual(r[0].reasonCodes,['observed_gap_after_review']);
 assert.equal(r[0].uncertainty,'low');assert.deepEqual(r[0].evidenceRefs,['a','b','c']);assert.equal(r[0].currentValidatedLevel,2);assert.equal(r[0].targetLevel,3);
});
test('G2 inactive/no-data user without profile receives an exploratory start, not a deficit',()=>{
 const v=canonicalCompetencyView([],{userId:'u',organizationId:null},null,now);
 const result=recommendLearning({...input(),view:v,catalog:recommendationCatalog({...gates,organizationId:null})});
 assert.ok(result.recommendations.length);assert.ok(result.recommendations.every(r=>r.reasonCodes[0]==='exploratory_start'&&r.uncertainty==='insufficient'));
});
test('G2 reevaluation only after a reviewed base activity at least 30 days old',()=>{
 const cat=recommendationCatalog(gates),re=cat.find(i=>i.reevaluationOf);
 assert.equal(itemExclusion(re,input()),'prerequisite_pending');
 const fresh={completed:[{activityKey:re.reevaluationOf,completedAt:'2026-10-20T00:00:00Z',humanReviewed:true}]};
 assert.equal(itemExclusion(re,input([],fresh)),'prerequisite_pending');
 const old={completed:[{activityKey:re.reevaluationOf,completedAt:'2026-09-01T00:00:00Z',humanReviewed:true}]};
 assert.equal(itemExclusion(re,input([],old)),null);
 assert.ok(recommendLearning(input([],old)).recommendations.some(r=>r.reasonCodes[0]==='reevaluation_due'));
});
test('G2 language notice instead of hiding Spanish-only content',()=>{
 assert.ok(recommendLearning(input([],{locale:'en'})).recommendations.every(r=>r.languageNotice));
});

test('G6 passport status contract unchanged (regression)',()=>{
 assert.equal(passportStatus(3,3).key,'demonstrated');assert.equal(passportStatus(3,2).key,'practiced');
 assert.equal(passportStatus(0,0).key,'developing');assert.equal(passportStatus(5,9).key,'practiced');
});
test('G6 timeline separates practice, provisional and reviewed; corrections are traceable',()=>{
 const rows=[row('auto',{review_source:'auto',kind:'exercise'}),row('self',{review_source:'self',independent_key:'c1',observed_at:'2026-10-03T00:00:00Z'}),
  row('fix',{independent_key:'c1',observed_at:'2026-10-02T00:00:00Z'}),row('err',{critical_errors:['privacy']}),row('future',{observed_at:'2027-01-01T00:00:00Z'})];
 const t=passportTimeline(rows,now);
 assert.ok(!t.some(e=>e.id==='future'));
 const by=Object.fromEntries(t.map(e=>[e.id,e]));
 assert.equal(by.auto.stage,'practice');assert.equal(by.self.stage,'provisional');assert.equal(by.fix.stage,'reviewed');assert.equal(by.err.stage,'practice');
 assert.equal(by.self.superseded,true);assert.equal(by.fix.superseded,false);
 assert.equal(evidenceStage(row('x',{review_source:'admin'})),'reviewed');
});
test('G6 evolution uses as-of canonical reads and claims never certify',()=>{
 const rows=[row('a',{observed_at:'2026-06-01T00:00:00Z'}),row('b',{observed_at:'2026-06-02T00:00:00Z'}),row('c',{observed_at:'2026-10-01T00:00:00Z'})];
 const evo=passportEvolution(rows,scope,profile,now,6).find(e=>e.key==='communication');
 assert.equal(evo.points.length,6);assert.equal(evo.points.at(-1).level,3);assert.equal(evo.points[0].level,null);
 const v=canonicalCompetencyView(rows,scope,profile,now);
 assert.equal(passportClaim(v.competencies[0]),'validated');assert.equal(passportClaim(v.competencies[1]),'no_data');
});
test('G6 reviewed cases and deliverables are unique per independent case',()=>{
 const cases=passportCases([row('a',{kind:'project',independent_key:'k'}),row('b',{kind:'project',independent_key:'k',observed_at:'2026-10-05T00:00:00Z'}),row('c',{kind:'exercise'}),row('d',{review_source:'self'})]);
 assert.deepEqual(cases.map(c=>c.id),['b']);
});
test('G6 Detroid experiences: repeated attempts of one case family are one practice experience',()=>{
 const commands=[['request','promise'],['commitment','check'],['review','recover']].map(([node,choice],i)=>({requestId:'r'+i,node,choice,reason:'Explico los datos, riesgos y comprobación.',confidence:70,assistance:'independent'}));
 const attempt=id=>({id,ownerId:'u',organizationId:'o',scenarioId:FIRST_CHAPTER.id,scenarioVersion:1,company:'Empresa ficticia',revision:1,commands:structuredClone(commands)});
 const exp=passportDetroidExperiences([proposeDecisionEvidence(attempt('a1'),FIRST_CHAPTER,MAPPING),proposeDecisionEvidence(attempt('a2'),FIRST_CHAPTER,MAPPING)]);
 assert.equal(exp.length,1);assert.equal(exp[0].attempts,2);assert.equal(exp[0].grantsValidatedCompetency,false);assert.equal(exp[0].grantsCertificate,false);
 assert.equal(exp[0].stage,'practice_pending_review');
});
