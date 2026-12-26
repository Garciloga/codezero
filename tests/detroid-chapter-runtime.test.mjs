import test from 'node:test';
import assert from 'node:assert/strict';
import {runtimeChapter,CHAPTER_RELEASES,accessibleChapters} from '../lib/detroid/chapter-runtime.ts';
import {DETROID_AUTHORED_SCENARIOS} from '../lib/detroid/scenarios/index.ts';
import {DETROID_ENDING_GATES} from '../lib/detroid/scenarios/ending-gates.ts';
import {decide,replay,learnerView,validateScenario} from '../lib/detroid/engine.ts';
import {CHAPTER_RUBRICS} from '../lib/detroid/chapter-rubrics.ts';
import {validateEvidenceMapping} from '../lib/detroid/evidence-candidates.ts';
import {releasedEvidenceMapping} from '../lib/detroid/chapter-academics.ts';
import {readCampaignProgress} from '../lib/detroid/campaign-progress.ts';
const cmd=(node,choice,i)=>({requestId:'r'+i,node,choice,reason:'Explico evidencia, riesgos y siguiente comprobación.',confidence:50,assistance:'independent'});
for(const source of DETROID_AUTHORED_SCENARIOS.slice(1))test(source.id+': immutable v1 and native conditional v2 keep a fallback and deny unearned strong endings',()=>{
 const before=JSON.stringify(source),v2=runtimeChapter(source.id,2),gate=DETROID_ENDING_GATES[source.id];validateScenario(v2);
 let earned=null,denied=null;
 function visit(commands){
  const state=replay(source,commands);if(state.node===gate.decisionNode){if(state.metrics.evidence>=gate.minEvidence)earned??=commands;else denied??=commands;return;}
  if(state.finished||earned&&denied)return;
  for(const c of learnerView(source,commands).choices){visit([...commands,cmd(state.node,c.id,commands.length)]);if(earned&&denied)break;}
 }
 visit([]);assert.ok(earned&&denied);
 const node=source.nodes.find(n=>n.id===gate.decisionNode),strong=node.choices.find(c=>c.next===gate.strongEnding),fallback=node.choices.find(c=>c.next===gate.fallbackEnding);
 assert.ok(!learnerView(v2,denied).choices.some(c=>c.id===strong.id));
 assert.ok(learnerView(v2,denied).choices.some(c=>c.id===fallback.id));
 assert.throws(()=>decide(v2,denied,cmd(node.id,strong.id,denied.length)),/INVALID_TRANSITION/);
 assert.equal(decide(source,denied,cmd(node.id,strong.id,denied.length)).finished,true);
 assert.equal(decide(v2,earned,cmd(node.id,strong.id,earned.length)).finished,true);
 assert.equal(JSON.stringify(source),before);
});
test('owner-approved rubric definitions cover every decision and preserve Starter ceiling',()=>{
 assert.equal(CHAPTER_RUBRICS.length,23);
 for(const r of CHAPTER_RUBRICS){validateEvidenceMapping(runtimeChapter(r.mapping.scenarioId,2),r.mapping);assert.equal(r.reviewStatus,'pending_human_approval');assert.ok(r.criteria.every(c=>c.requiresHumanReview&&c.criterion&&c.evidenceToReview.length));assert.deepEqual(releasedEvidenceMapping(r.mapping.scenarioId,2),r.mapping);}
 assert.deepEqual(accessibleChapters('pro','learner').map(c=>c.chapter),Array.from({length:24},(_,i)=>i+1));
 assert.deepEqual(accessibleChapters('starter','owner',CHAPTER_RELEASES.map(c=>({...c,status:'released'}))).map(c=>c.chapter),[1]);
});
function fixture({finished=true,plan='pro',revoked=false,conflict=false}={}){
 const releases=CHAPTER_RELEASES.slice(0,4).map(r=>({...r,status:'released'})),actor={id:'u',active:true};
 const service={attempts:async()=>({attempts:[{id:'a',scenarioId:releases[0].scenarioId,scenarioVersion:1,revision:3}],nextCursor:null}),journey:async()=>({revision:conflict?4:3,finished})};
 return ()=>readCampaignProgress({actor,service,plan,role:'learner',releases,revalidate:async()=>!revoked});
}
test('progress opens only the next released chapter from saved finished journeys, never from grades',async()=>{
 const p=await fixture()();assert.equal(p.chapters[1].unlocked,true);assert.equal(p.chapters[2].unlocked,false);assert.equal(p.awardsCertificate,false);
 assert.equal((await fixture({finished:false})()).chapters[1].unlocked,false);
 assert.equal((await fixture({plan:'starter'})()).chapters.length,1);
});
test('progress rejects revoked sessions and concurrent revision drift instead of exposing stale data',async()=>{
 await assert.rejects(fixture({revoked:true})(),/FORBIDDEN/);await assert.rejects(fixture({conflict:true})(),/REVISION_CONFLICT/);
});

test('downgraded Starter history skips restricted metadata and fills valid cursor pages',async()=>{
 const {entitledAttemptPage}=await import('../lib/detroid/entitled-attempts.ts');
 const {validAttemptList}=await import('../lib/detroid/attempt-list.ts');
 const first={id:'visible',scenarioId:'account-in-risk',scenarioVersion:1,company:'Ficticia',revision:1,createdAt:'2026-10-28T10:00:00.000000Z',updatedAt:'2026-10-28T10:00:00.000000Z'};
 const hidden={...first,id:'hidden',scenarioId:'restricted',company:'Hidden company'};
 let calls=0;const list=async()=>++calls===1?{attempts:Array.from({length:10},(_,i)=>({...hidden,id:'hidden-'+i})),nextCursor:first.createdAt+'~hidden-9'}:{attempts:[first],nextCursor:null};
 const result=await entitledAttemptPage(list,{id:'user',active:true},null,id=>id==='account-in-risk');assert.equal(calls,2);assert.equal(validAttemptList(result),true);assert.ok(!JSON.stringify(result).includes('Hidden company'));assert.equal(result.attempts[0].id,'visible');
 const ten=await entitledAttemptPage(async()=>({attempts:Array.from({length:10},(_,i)=>({...first,id:'v-'+i})),nextCursor:null}),{id:'user',active:true},null,()=>true);assert.equal(validAttemptList(ten),true);
});
