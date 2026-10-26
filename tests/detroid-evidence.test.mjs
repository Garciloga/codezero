import test from 'node:test';
import assert from 'node:assert/strict';
import {validateScenario} from '../lib/detroid/engine.ts';
import {FIRST_CHAPTER,RENEWAL_CASE} from '../lib/detroid/campaign.ts';
import {evidenceCandidate,reviewedEvidence,latestReviewPerCandidate,draftForReview,RUBRICS,DETROID_CASES} from '../lib/detroid/evidence.ts';
import {competencyProfile,DEFAULT_JOB_PROFILES} from '../lib/competency-matrix.ts';
import {recommend,closureStatus,DETROID_ACTIVITY_LINKS} from '../lib/adaptive-academy.ts';

const user='11111111-1111-4111-8111-111111111111',lead='22222222-2222-4222-8222-222222222222',org='33333333-3333-4333-8333-333333333333';
const cmd=(i,node,choice,assistance='independent')=>({requestId:'r'+i,node,choice,reason:'Revisé los datos disponibles y los compromisos del cliente.',confidence:60,assistance});
const attempt=(scenario,commands,id='a1')=>({id,ownerId:user,organizationId:org,scenarioId:scenario.id,scenarioVersion:scenario.version,company:'Horizonte',revision:commands.length,commands});
const path1=[cmd(1,'request','investigate'),cmd(2,'findings','ask'),cmd(3,'coordination','scope'),cmd(4,'commitment','check'),cmd(5,'review','recover')];
const path2=[cmd(1,'brief','evidence'),cmd(2,'meeting','plan'),cmd(3,'terms','conditional')];
const feedback='Diagnóstico sólido; el plan carece de una verificación medible del resultado.';
const review=(id,scores,o={})=>({id,reviewerId:lead,reviewerRole:'manager',scores,criticalErrors:[],feedback,reviewedAt:'2026-10-21T00:00:00Z',...o});

test('both CS→AM cases are valid scenarios and every rubric observation references a real choice',()=>{
 for(const s of DETROID_CASES){validateScenario(s);const r=RUBRICS.find(r=>r.scenarioId===s.id);
  for(const k of Object.keys(r.observations)){const [n,c]=k.split(':');assert.ok(s.nodes.find(x=>x.id===n)?.choices.some(x=>x.id===c),k);}
  for(const obs of Object.values(r.observations).flat())assert.ok(r.competencies.includes(obs.competency));}
 assert.notEqual(RUBRICS[0].caseId,RUBRICS[1].caseId);
});
test('unfinished or mismatched attempts produce no candidate; candidates carry no level',()=>{
 assert.throws(()=>evidenceCandidate(FIRST_CHAPTER,attempt(FIRST_CHAPTER,path1.slice(0,2)),'2026-10-20T00:00:00Z'),/ATTEMPT_NOT_FINISHED/);
 assert.throws(()=>evidenceCandidate(RENEWAL_CASE,attempt(FIRST_CHAPTER,path1),'2026-10-20T00:00:00Z'),/SCENARIO_MISMATCH/);
 const c=evidenceCandidate(FIRST_CHAPTER,attempt(FIRST_CHAPTER,path1),'2026-10-20T00:00:00Z');
 assert.equal(c.reviewState,'pending_human_review');assert.equal(c.independentKey,'detroid:account-in-risk');
 assert.ok(!('level' in c)&&!('competency_scores' in c));assert.equal(c.decisions.length,5);
 assert.deepEqual(c.decisions[0].observations,[{competency:'diagnosis',signal:'supports',code:'checks_before_committing'}]);
 assert.deepEqual(evidenceCandidate(FIRST_CHAPTER,attempt(FIRST_CHAPTER,path1),'2026-10-20T00:00:00Z'),c);
 assert.equal(evidenceCandidate(FIRST_CHAPTER,attempt(FIRST_CHAPTER,[cmd(1,'request','investigate','guided'),...path1.slice(1)]),'2026-10-20T00:00:00Z').assistance,'guided');
});
test('review rules: no self review, rubric competencies only, real feedback, allowed errors',()=>{
 const c=evidenceCandidate(FIRST_CHAPTER,attempt(FIRST_CHAPTER,path1),'2026-10-20T00:00:00Z');
 assert.throws(()=>reviewedEvidence(c,review('e',{planning:2},{reviewerId:user})),/SELF_REVIEW/);
 assert.throws(()=>reviewedEvidence(c,review('e',{negotiation:3})),/INVALID_SCORES/);
 assert.throws(()=>reviewedEvidence(c,review('e',{planning:2})),/INVALID_SCORES/); // partial scoring rejected like the SQL rule
 assert.throws(()=>reviewedEvidence(c,review('e',{planning:5})),/INVALID_SCORES/);
 assert.throws(()=>reviewedEvidence(c,review('e',{planning:2,diagnosis:3,communication:3},{feedback:'ok'})),/INVALID_FEEDBACK/);
 assert.throws(()=>reviewedEvidence(c,review('e',{planning:2,diagnosis:3,communication:3},{criticalErrors:['rude']})),/INVALID_ERRORS/);
 assert.throws(()=>reviewedEvidence(c,review('e',{planning:2,diagnosis:3,communication:3},{reviewedAt:'2026-10-01T00:00:00Z'})),/INVALID_DATE/);
 const e=reviewedEvidence(c,review('e',{planning:2,diagnosis:3,communication:3}));
 assert.equal(e.independent_key,'detroid:account-in-risk');assert.equal(e.review_source,'manager');assert.equal(e.observed_at,'2026-10-20T00:00:00Z');
 // Corrections: latest review per candidate wins; replaying the case adds no independent coverage.
 const fix={...reviewedEvidence(c,review('f',{planning:3,diagnosis:3,communication:3},{reviewedAt:'2026-10-22T00:00:00Z'})),reviewed_at:'2026-10-22T00:00:00Z'};
 assert.deepEqual(latestReviewPerCandidate([{...e,reviewed_at:'2026-10-21T00:00:00Z'},fix]).map(r=>r.id),['f']);
});
test('end to end: decision → provisional → review → profile → recommendation → reevaluation in another case',()=>{
 const base=DEFAULT_JOB_PROFILES.find(p=>p.position_key==='customer_success');
 // Isolate planning: other competencies have no expectation in this fixture.
 const cs={...base,expected:Object.fromEntries(Object.keys(base.expected).map(k=>[k,k==='planning'?3:0]))};
 // Two earlier reviewed course deliverables plus one reviewed Detroid case for planning.
 const prior=['x','y'].map(k=>({id:k,user_id:user,organization_id:org,activity_key:'course-'+k,independent_key:'course-'+k,kind:'deliverable',competency_scores:{planning:2},assistance:'independent',review_source:'manager',observed_at:'2026-10-10T00:00:00Z',critical_errors:[]}));
 const c1=evidenceCandidate(FIRST_CHAPTER,attempt(FIRST_CHAPTER,path1),'2026-10-20T00:00:00Z');
 const e1=reviewedEvidence(c1,review('e1',{planning:2,diagnosis:3,communication:3}));
 const now='2026-10-26T12:00:00Z',at=new Date(now);
 const profile=competencyProfile([...prior,e1],cs,at);
 assert.equal(profile.competencies.find(c=>c.key==='planning').level,2);
 const catalog=DETROID_ACTIVITY_LINKS.map(l=>({activityKey:l.activityKey,title:l.activityKey,href:'/detroid',state:'published',entitled:true,authorized:true,locales:['es']}));
 const recs=recommend({profile,links:DETROID_ACTIVITY_LINKS,catalog,locale:'es',now});
 const r=recs.find(r=>r.targetCompetency==='planning');
 assert.ok(r.reasonCodes.includes('observed_gap'));
 assert.equal(r.activity.key,'detroid:renewal-scope:v1'); // never the case already counted
 assert.ok(r.evidenceRefs.includes('e1'));
 const c2=evidenceCandidate(RENEWAL_CASE,attempt(RENEWAL_CASE,path2,'a2'),'2026-11-05T00:00:00Z');
 const e2=reviewedEvidence(c2,review('e2',{planning:3,negotiation:3,communication:3},{reviewedAt:'2026-11-06T00:00:00Z',reevaluationOf:'e1'}));
 assert.deepEqual(closureStatus(r,[{id:e2.id,competency:'planning',independentKey:e2.independent_key,level:3,reviewed:true,observedAt:e2.observed_at}]),{state:'closed',evidenceId:'e2'});
 const after=competencyProfile([...prior,e1,e2],cs,new Date('2026-11-07T00:00:00Z')).competencies.find(c=>c.key==='planning');
 assert.equal(after.count,4);assert.equal(after.level,3);
});

import {decodeWrite} from '../lib/detroid/http.ts';
import {playableCase,PLAYABLE_CASES} from '../lib/detroid/campaign.ts';
import {journey} from '../lib/detroid/retrospective.ts';
import {loadTs} from './helpers/load-typescript.mjs';
import {detroidCopy} from '../lib/localization/detroid.ts';
import {readFileSync} from 'node:fs';
test('renewal-scope is startable only through the server registry',()=>{
 assert.equal(decodeWrite({action:'start',id:'a',company:'X',scenario:'renewal-scope'}).scenario,'renewal-scope');
 assert.equal(decodeWrite({action:'start',id:'a',company:'X',scenario:'../x'}),null);
 assert.equal(decodeWrite({action:'start',id:'a',company:'X',scenario:'renewal-scope',version:9}),null);
 assert.equal(playableCase('renewal-scope').id,'renewal-scope');assert.equal(playableCase('unknown'),null);assert.equal(playableCase('renewal-scope',2),null);
 const route=readFileSync(new URL('../app/api/detroid/route.ts',import.meta.url),'utf8');
 assert.match(route,/playableCase\(input\.scenario\)/);assert.doesNotMatch(route,/scenarioVersion:input/);
 for(const s of PLAYABLE_CASES)assert.ok(RUBRICS.some(r=>r.scenarioId===s.id&&r.scenarioVersion===s.version),s.id);
});
test('every renewal-scope scene and choice is translated server-side; case names in four locales',()=>{
 const {presentJourney}=loadTs('lib/detroid/presentation-server.ts');
 const paths=[[cmd(1,'brief','pitch'),cmd(2,'meeting','discount'),cmd(3,'terms','full')],[cmd(1,'brief','evidence'),cmd(2,'meeting','defer'),cmd(3,'terms','conditional')],[cmd(1,'brief','evidence'),cmd(2,'meeting','plan')]];
 for(const locale of ['en','pt','fr'])for(const p of paths)for(let i=0;i<=p.length;i++){
  const view=presentJourney(journey(RENEWAL_CASE,p.slice(0,i)),locale);
  for(const n of view.nodes){assert.ok(n.title&&!RENEWAL_CASE.nodes.some(x=>x.title===n.title),locale+n.id);}
  for(const c of view.choices)assert.ok(!RENEWAL_CASE.nodes.flatMap(x=>x.choices).some(x=>x.label===c.label),locale+c.id);
 }
 for(const l of ['es','en','pt','fr'])assert.deepEqual(Object.keys(detroidCopy(l).cases),['account-in-risk','renewal-scope']);
});
test('request_review wire carries only id and revision; the server rebuilds the candidate',()=>{
 const closing='Acordé renovar el alcance actual y condicionar la ampliación a la adopción verificada; acepto el riesgo de capacidad y lo compruebo en 30 días.';
 assert.deepEqual(decodeWrite({action:'request_review',id:'a',revision:5,closing}),{action:'request_review',id:'a',revision:5,closing});
 for(const c of [undefined,'corto','x'.repeat(6001),closing+'\u0007'])assert.equal(decodeWrite({action:'request_review',id:'a',revision:5,closing:c}),null);
 const cand=evidenceCandidate(RENEWAL_CASE,attempt(RENEWAL_CASE,path2),'2026-10-20T00:00:00Z');
 assert.match(draftForReview(RENEWAL_CASE,cand,closing),/Entregable de cierre:\nAcordé renovar/);
 for(const bad of [{action:'request_review',id:'a',revision:5,candidate:{}},{action:'request_review',id:'a',revision:-1},{action:'request_review',id:'a',revision:5,scores:{planning:4}}])assert.equal(decodeWrite(bad),null);
 const server=readFileSync(new URL('../lib/detroid/server.ts',import.meta.url),'utf8');
 assert.match(server,/await service\.resume\(actor,id\);[\s\S]*evidenceCandidate\(scenario,attempt/);assert.match(server,/submit_detroid_review/);
});
import {reviewStatus} from '../lib/detroid/evidence.ts';
test('review status comes from the server; unreadable sources are unknown, never "not requested"',()=>{
 assert.equal(reviewStatus(null,0),'not_requested');
 assert.equal(reviewStatus({id:'s'},0),'pending_human_review');
 assert.equal(reviewStatus({id:'s'},2),'reviewed');
 assert.equal(reviewStatus(undefined,undefined),'unknown');
 assert.equal(reviewStatus({id:'s'},null),'unknown');
 const server=readFileSync(new URL('../lib/detroid/server.ts',import.meta.url),'utf8'),player=readFileSync(new URL('../app/components/detroid-player.tsx',import.meta.url),'utf8');
 assert.match(server,/eq\('user_id',actor\.id\)\.eq\('answers->0->>detroid_candidate',key\)/);
 assert.doesNotMatch(player,/setReviewRequested/);assert.match(player,/attempt\.review==='pending_human_review'/);
});
test('leader visibility: only owner/admin UI, server-validated values, restrictive SQL and review guard',()=>{
 const page=readFileSync(new URL('../app/teams/[organizationId]/settings/page.tsx',import.meta.url),'utf8'),route=readFileSync(new URL('../app/api/company/manage/route.ts',import.meta.url),'utf8'),sql=readFileSync(new URL('../supabase/local_qa_drafts/detroid_leader_visibility.DRAFT.sql',import.meta.url),'utf8');
 assert.match(page,/session\.manager&&detroidAccess&&/);assert.match(route,/\['none','view','review'\]\.includes\(access\)/);assert.match(route,/p_actor:session\.user\.id/);
 assert.match(sql,/default 'none'/);assert.equal((sql.match(/as restrictive for select/g)??[]).length,2);assert.match(sql,/DETROID_REVIEW_NOT_ALLOWED/);assert.match(sql,/detroid_leader_access_changed/);
});
