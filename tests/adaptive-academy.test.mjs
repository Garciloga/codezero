import test from 'node:test';
import assert from 'node:assert/strict';
import {competencyProfile,DEFAULT_JOB_PROFILES} from '../lib/competency-matrix.ts';
import {competencySignals} from '../lib/detroid/progress.ts';
import {recommend,eligibleActivities,closureStatus,DETROID_ACTIVITY_LINKS} from '../lib/adaptive-academy.ts';

const now='2026-10-26T12:00:00Z',at=new Date(now);
const cs=DEFAULT_JOB_PROFILES.find(p=>p.position_key==='customer_success');
const ev=(id,key,score,o={})=>({id,user_id:'u',organization_id:null,activity_key:'a-'+id,independent_key:'case-'+id,kind:'deliverable',competency_scores:{[key]:score},assistance:'independent',review_source:'manager',observed_at:'2026-10-01T00:00:00Z',critical_errors:[],...o});
const live=(activityKey,o={})=>({activityKey,title:activityKey,href:'/courses/'+activityKey,state:'published',entitled:true,authorized:true,locales:['es','en','pt','fr'],...o});
const links=[
 {activityKey:'diag-course',kind:'course',competencies:['diagnosis'],rubricVersion:1},
 {activityKey:'plan-course',kind:'course',competencies:['planning'],rubricVersion:1},
 {activityKey:'comm-course',kind:'course',competencies:['communication'],rubricVersion:1},
 {activityKey:'data-course',kind:'course',competencies:['data'],rubricVersion:1},
 ...DETROID_ACTIVITY_LINKS,
];
const catalog=[live('diag-course'),live('plan-course'),live('comm-course'),live('data-course'),live('detroid:account-in-risk:v1',{href:'/detroid'})];
const base=(evidence=[],o={})=>({profile:competencyProfile(evidence,cs,at),links,catalog,locale:'es',now,...o});

test('never proposes drafts, locked, unauthorized, untranslated or external activities',()=>{
 const bad=[live('diag-course',{state:'draft'}),live('plan-course',{entitled:false}),live('comm-course',{authorized:false}),live('data-course',{locales:['en']}),live('detroid:account-in-risk:v1',{href:'//evil.example'})];
 assert.deepEqual(eligibleActivities(links,bad,'es'),[]);
 assert.deepEqual(recommend(base([],{catalog:bad})),[]);
});
test('at most three, one per competency and activity, each fully explained',()=>{
 const recs=recommend(base());
 assert.equal(recs.length,3);
 assert.equal(new Set(recs.map(r=>r.targetCompetency)).size,3);
 assert.equal(new Set(recs.map(r=>r.activity.key)).size,3);
 for(const r of recs){assert.ok(r.reasonCodes.length);assert.ok(r.objective.level>=1);assert.equal(r.closure.reviewed,true);assert.equal(r.state,'proposed');}
 // No data is unknown, not low performance.
 assert.ok(recs.every(r=>r.reasonCodes.includes('insufficient_evidence')&&r.uncertainty==='insufficient'&&!r.reasonCodes.includes('observed_gap')));
});
test('deterministic and idempotent',()=>{
 assert.deepEqual(recommend(base()),recommend(base()));
 assert.match(recommend(base())[0].id,/^rec_[0-9a-z]+$/);
});
test('accepted plan action wins and uses the agreed activity',()=>{
 const recs=recommend(base([],{goals:[{key:'data',target:2,source:'organization',planId:'p1',activity:'data-course'}]}));
 assert.equal(recs[0].targetCompetency,'data');assert.equal(recs[0].activity.key,'data-course');
 assert.deepEqual(recs[0].reasonCodes.slice(0,1),['accepted_plan_action']);assert.equal(recs[0].objective.source,'organization');
});
test('dismissed pairs are skipped until their date; completed courses are not repeated',()=>{
 const recs=recommend(base([],{dismissed:[{activityKey:'diag-course',competency:'diagnosis',until:null}],completed:['plan-course']}));
 assert.ok(!recs.some(r=>r.activity.key==='diag-course'||r.activity.key==='plan-course'));
 const expired=recommend(base([],{dismissed:[{activityKey:'diag-course',competency:'diagnosis',until:'2026-01-01T00:00:00Z'}]}));
 assert.ok(expired.some(r=>r.activity.key==='diag-course'));
});
test('Detroid decision → recommendation → reevaluation in a different case closes it',()=>{
 // Three reviewed cases for planning at level 2 (expected 3): observed gap, evidence-backed.
 const evidence=[ev('1','planning',2),ev('2','planning',2),ev('3','planning',2,{independent_key:'detroid-cs-am-renewal-adoption'})];
 const signals=competencySignals(['detroid-cs-am-renewal-adoption','b','c'].map((caseId,i)=>({id:'d'+(i+1),competency:'planning',caseId,observedAt:'2026-10-20T00:00:00Z',level:2,review:'reviewed',assistance:'independent'})),[{competency:'planning',expected:3}],now);
 const recs=recommend(base(evidence,{detroid:signals,links:links.filter(l=>l.competencies.includes('planning')),catalog}));
 const r=recs.find(r=>r.targetCompetency==='planning');assert.ok(r);
 assert.deepEqual(r.reasonCodes,['observed_gap','detroid_needs_practice']);
 assert.equal(r.activity.key,'plan-course'); // the already-used Detroid case is never offered for reevaluation
 assert.ok(r.evidenceRefs.includes('d1')&&r.evidenceRefs.includes('1'));
 assert.equal(r.closure.minLevel,3);assert.ok(r.closure.differentCaseFrom.includes('detroid-cs-am-renewal-adoption'));
 const same={id:'x',competency:'planning',independentKey:'detroid-cs-am-renewal-adoption',level:4,reviewed:true,observedAt:'2026-11-01T00:00:00Z'};
 assert.equal(closureStatus(r,[same]).state,'open');
 assert.equal(closureStatus(r,[{...same,id:'y',independentKey:'case-new',reviewed:false}]).state,'review_pending');
 assert.equal(closureStatus(r,[{...same,id:'z',independentKey:'case-new',level:2}]).state,'reinforce');
 assert.deepEqual(closureStatus(r,[{...same,id:'w',independentKey:'case-new'}]),{state:'closed',evidenceId:'w'});
 assert.equal(closureStatus(r,[{...same,id:'old',independentKey:'case-new',observedAt:'2026-10-01T00:00:00Z'}]).state,'open');
});
test('demonstrated competency suggests transfer to a new Detroid case, reinforcement for stale evidence',()=>{
 const solo=[{activityKey:'detroid:account-in-risk:v1',kind:'detroid_case',competencies:['diagnosis'],rubricVersion:1,caseId:'detroid-cs-am-renewal-adoption'},links[0]];
 const strong=[1,2,3].map(i=>ev('s'+i,'diagnosis',3));
 const recs=recommend(base(strong,{links:solo,profile:competencyProfile(strong,{...cs,expected:{...cs.expected,diagnosis:3}},at)}));
 const t=recs.find(r=>r.targetCompetency==='diagnosis');
 assert.deepEqual(t.reasonCodes,['transfer_to_new_case']);assert.equal(t.activity.kind,'detroid_case');assert.equal(t.requiresReview,true);
 const old=[1,2,3].map(i=>ev('o'+i,'diagnosis',3,{observed_at:'2026-01-01T00:00:00Z'}));
 const stale=recommend(base(old,{links:solo}));
 assert.ok(stale.find(r=>r.targetCompetency==='diagnosis').reasonCodes.includes('reinforcement_due'));
});
test('no eligible activity yields no proposal rather than a broken link',()=>{
 assert.deepEqual(recommend(base([],{links:[],catalog:[]})),[]);
 assert.throws(()=>recommend(base([],{now:'nope'})),/INVALID_DATE/);
});

import {assembleSources} from '../lib/adaptive-academy.ts';
import {readFileSync} from 'node:fs';
const course=(slug,o={})=>({courseId:'c-'+slug,slug,versionId:'v-'+slug,version:2,title:slug,lessons:2,...o});
test('server sources: only live assignments of the active organization link courses to competencies',()=>{
 const s=assembleSources({userId:'u',organizationId:'org',detroid:false,courses:[course('a'),course('b'),course('c')],
  assignments:[{course_id:'c-a',competency:'planning',organization_id:'org',revoked_at:null},{course_id:'c-b',competency:'data',organization_id:'other',revoked_at:null},{course_id:'c-c',competency:'data',organization_id:'org',revoked_at:'2026-10-01'},{course_id:'c-x',competency:'data',organization_id:'org',revoked_at:null},{course_id:'c-a',competency:'bogus',organization_id:'org',revoked_at:null}],
  reads:[{version_id:'v-a',module_index:0,lesson_index:0},{version_id:'v-a',module_index:0,lesson_index:0}],
  plans:[{id:'p',organization_id:'org',user_id:'u',state:'accepted',goals:[{key:'planning',target:3,activity:'course:a:v2'},{key:'data',target:2,activity:'free text'}]},{id:'q',organization_id:'org',user_id:'u',state:'proposed',goals:[{key:'technical',target:2}]},{id:'r',organization_id:'org',user_id:'other',state:'accepted',goals:[{key:'technical',target:2}]}]});
 assert.deepEqual(s.links.map(l=>[l.activityKey,l.competencies]),[['course:a:v2',['planning']]]);
 assert.deepEqual(s.inProgress,['course:a:v2']);assert.deepEqual(s.completed,[]);
 assert.deepEqual(s.goals.map(g=>[g.key,g.activity]),[['planning','course:a:v2'],['data',undefined]]);
 const personal=assembleSources({userId:'u',organizationId:null,detroid:true,courses:[course('a')],assignments:[{course_id:'c-a',competency:'planning',organization_id:'org',revoked_at:null}],reads:[],plans:[]});
 assert.deepEqual(personal.links.map(l=>l.activityKey),['detroid:account-in-risk:v1','detroid:renewal-scope:v1']);
});
test('/inicio wires B3 behind its own flag without replacing existing widgets',()=>{
 const page=readFileSync(new URL('../app/inicio/page.tsx',import.meta.url),'utf8'),server=readFileSync(new URL('../lib/adaptive-academy-server.ts',import.meta.url),'utf8');
 assert.match(server,/GARCILOGA_ADAPTIVE_ACADEMY==='1'/);assert.match(server,/^import 'server-only'/);
 assert.match(page,/loadHomeRecommendations\(userId,orgId,reviewed/);assert.match(page,/PublishedCourseSummary/);
});

import {activeFeedback,parseFeedbackForm} from '../lib/adaptive-academy.ts';
test('feedback: latest event wins, postponements expire, restore unmutes',()=>{
 const row=(id,action,created_at,until=null,activity_key='course:a:v2')=>({id,activity_key,competency:'planning',action,until,created_at});
 assert.deepEqual(activeFeedback([row(1,'dismissed','2026-10-01T00:00:00Z')],now),[{activityKey:'course:a:v2',competency:'planning',until:null,recommendationId:null}]);
 assert.deepEqual(activeFeedback([row(1,'dismissed','2026-10-01T00:00:00Z'),row(2,'restored','2026-10-02T00:00:00Z')],now),[]);
 assert.deepEqual(activeFeedback([row(3,'postponed','2026-10-01T00:00:00Z','2026-10-08T00:00:00Z')],now),[]);
 assert.equal(activeFeedback([row(4,'postponed','2026-10-25T00:00:00Z','2026-11-01T00:00:00Z')],now).length,1);
 // A dismissed recommendation disappears from the next computation.
 const first=recommend(base())[0];
 const after=recommend(base([],{dismissed:activeFeedback([row(5,'dismissed','2026-10-25T00:00:00Z',null,first.activity.key)].map(r=>({...r,competency:first.targetCompetency})),now)}));
 assert.ok(!after.some(r=>r.activity.key===first.activity.key&&r.targetCompetency===first.targetCompetency));
});
test('feedback form is strict and postponement length is fixed by the server',()=>{
 const f={request_id:'aaaaaaaa-aaaa-4aaa-8aaa-000000000001',recommendation_id:'rec_abc',activity_key:'course:a:v2',competency:'planning',action:'postponed',organization_id:''};
 const p=parseFeedbackForm(f,new Date(now));assert.equal(p.until,'2026-11-02T12:00:00.000Z');assert.equal(p.organization_id,null);
 assert.equal(parseFeedbackForm({...f,action:'dismissed'},new Date(now)).until,null);
 for(const bad of [{action:'accepted'},{competency:'leadership'},{request_id:'1'},{recommendation_id:'<x>'},{organization_id:'nope'},{activity_key:'https://x'}])assert.equal(parseFeedbackForm({...f,...bad},new Date(now)),null);
});

import {hiddenView} from '../lib/adaptive-academy.ts';
test('hidden list: restorable only while the activity is live, never more than ten',()=>{
 const muted=[{activityKey:'diag-course',competency:'diagnosis',until:null,recommendationId:'rec_a'},{activityKey:'gone',competency:'data',until:null,recommendationId:'rec_b'},{activityKey:'plan-course',competency:'planning',until:'2026-11-01T00:00:00Z',recommendationId:null}];
 assert.deepEqual(hiddenView(muted,catalog),[{activityKey:'diag-course',competency:'diagnosis',title:'diag-course',until:null,recommendationId:'rec_a'}]);
 assert.deepEqual(hiddenView(muted,[live('diag-course',{state:'archived'})]),[]);
});
