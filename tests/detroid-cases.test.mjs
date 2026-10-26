import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {validateScenario} from '../lib/detroid/engine.ts';
import {FIRST_CHAPTER,RENEWAL_CASE,PLAYABLE_CASES,playableCase} from '../lib/detroid/campaign.ts';
import {journey} from '../lib/detroid/retrospective.ts';
import {decodeWrite} from '../lib/detroid/http.ts';
import {detroidCopy} from '../lib/localization/detroid.ts';
import {competencyProfile,DEFAULT_JOB_PROFILES} from '../lib/competency-matrix.ts';
import {recommend,closureStatus,DETROID_ACTIVITY_LINKS} from '../lib/adaptive-academy.ts';
import {loadTs} from './helpers/load-typescript.mjs';
const cmd=(i,node,choice)=>({requestId:'r'+i,node,choice,reason:'Reviso los datos disponibles y los compromisos.',confidence:60,assistance:'independent'});

test('both playable CS→AM cases are valid and only the server registry starts them',()=>{
 for(const s of PLAYABLE_CASES)validateScenario(s);
 assert.deepEqual(PLAYABLE_CASES.map(s=>s.id),['account-in-risk','renewal-scope']);
 assert.equal(playableCase('renewal-scope').id,'renewal-scope');assert.equal(playableCase('unknown'),null);assert.equal(playableCase('renewal-scope',2),null);
 assert.equal(decodeWrite({action:'start',id:'a',company:'X',scenario:'renewal-scope'}).scenario,'renewal-scope');
 for(const bad of [{scenario:'../x'},{scenario:'renewal-scope',version:9}])assert.equal(decodeWrite({action:'start',id:'a',company:'X',...bad}),null);
 const route=readFileSync(new URL('../app/api/detroid/route.ts',import.meta.url),'utf8');
 assert.match(route,/playableCase\(input\.scenario\)/);assert.doesNotMatch(route,/scenarioVersion:input/);
});
test('renewal-scope scenes and choices are translated on the server; case names in four locales',()=>{
 const {presentJourney}=loadTs('lib/detroid/presentation-server.ts');
 const paths=[[cmd(1,'brief','pitch'),cmd(2,'meeting','discount'),cmd(3,'terms','full')],[cmd(1,'brief','evidence'),cmd(2,'meeting','defer'),cmd(3,'terms','conditional')],[cmd(1,'brief','evidence'),cmd(2,'meeting','plan')]];
 const spanish=new Set(RENEWAL_CASE.nodes.flatMap(n=>[n.title,...n.choices.map(c=>c.label)]));
 for(const locale of ['en','pt','fr'])for(const p of paths)for(let i=0;i<=p.length;i++){
  const view=presentJourney(journey(RENEWAL_CASE,p.slice(0,i)),locale);
  for(const n of view.nodes)assert.ok(n.title&&!spanish.has(n.title),locale+n.id);
  for(const c of view.choices)assert.ok(!spanish.has(c.label),locale+c.id);
 }
 for(const l of ['es','en','pt','fr'])assert.deepEqual(Object.keys(detroidCopy(l).cases),['account-in-risk','renewal-scope']);
});
test('academic submission UI is offered only for the case with an approved evidence mapping',()=>{
 const player=readFileSync(new URL('../app/components/detroid-player.tsx',import.meta.url),'utf8');
 assert.match(player,/attempt\.scenario==='account-in-risk'&&<DetroidSubmission/);
});
test('B3 cycle on the shared evidence model: reviewed case 1 → different case recommended → closure',()=>{
 const base=DEFAULT_JOB_PROFILES.find(p=>p.position_key==='customer_success');
 const cs={...base,expected:Object.fromEntries(Object.keys(base.expected).map(k=>[k,k==='planning'?3:0]))};
 const row=(id,key,scores,observed)=>({id,user_id:'u',organization_id:null,activity_key:key,independent_key:key,kind:'deliverable',competency_scores:scores,assistance:'independent',review_source:'admin',observed_at:observed,critical_errors:[]});
 // Shape written by review_training_practice for the shared Detroid activity (independent_key = content_key).
 const reviewed=row('e1','detroid-cs-am-renewal-adoption',{diagnosis:3,planning:2,communication:3},'2026-10-20T00:00:00Z');
 const prior=['x','y'].map(k=>row(k,'course-'+k,{planning:2},'2026-10-10T00:00:00Z'));
 const now='2026-10-26T12:00:00Z',profile=competencyProfile([...prior,reviewed],cs,new Date(now));
 const catalog=DETROID_ACTIVITY_LINKS.map(l=>({activityKey:l.activityKey,title:l.activityKey,href:'/detroid',state:'published',entitled:true,authorized:true,locales:['es']}));
 const r=recommend({profile,links:DETROID_ACTIVITY_LINKS,catalog,locale:'es',now}).find(r=>r.targetCompetency==='planning');
 assert.ok(r.reasonCodes.includes('observed_gap'));assert.equal(r.activity.key,'detroid:renewal-scope:v1');
 assert.ok(r.closure.differentCaseFrom.includes('detroid-cs-am-renewal-adoption'));
 assert.equal(closureStatus(r,[{id:'same',competency:'planning',independentKey:'detroid-cs-am-renewal-adoption',level:4,reviewed:true,observedAt:'2026-11-01T00:00:00Z'}]).state,'open');
 assert.deepEqual(closureStatus(r,[{id:'new',competency:'planning',independentKey:'course-z',level:3,reviewed:true,observedAt:'2026-11-01T00:00:00Z'}]),{state:'closed',evidenceId:'new'});
});
test('leader visibility: only owner/admin UI, server-validated values, restrictive SQL and review guard',()=>{
 const page=readFileSync(new URL('../app/teams/[organizationId]/settings/page.tsx',import.meta.url),'utf8'),route=readFileSync(new URL('../app/api/company/manage/route.ts',import.meta.url),'utf8'),sql=readFileSync(new URL('../supabase/local_qa_drafts/detroid_leader_visibility.DRAFT.sql',import.meta.url),'utf8');
 assert.match(page,/session\.manager&&detroidAccess&&/);assert.match(route,/\['none','view','review'\]\.includes\(access\)/);assert.match(route,/p_actor:session\.user\.id/);
 assert.match(sql,/default 'none'/);assert.equal((sql.match(/as restrictive for select/g)??[]).length,2);assert.match(sql,/DETROID_REVIEW_NOT_ALLOWED/);assert.doesNotMatch(sql,/'detroid:%'/);
});
test('company context: wire accepts only a UUID; the route starts it only for a live membership',async()=>{
 const org='33333333-3333-4333-8333-333333333333';
 assert.equal(decodeWrite({action:'start',id:'a',company:'X',organizationId:org}).organizationId,org);
 for(const bad of [{organizationId:'other'},{organizationId:123},{ownerId:'x'}])assert.equal(decodeWrite({action:'start',id:'a',company:'X',...bad}),null);
 let started=null;
 const service={start:async(_a,input)=>(started=input,{id:input.id})};
 const routes=loadTs('app/api/detroid/route.ts',{'../../../lib/detroid/server':{detroidEnabled:()=>true,personalDetroidSession:async()=>({actor:{id:'u',active:true},service,memberOf:new Set([org])})},'../../../lib/rate-limit':{consumeRateLimit:async()=>({allowed:true})}});
 const post=body=>routes.POST(new Request('https://qa.example.test/api/detroid',{method:'POST',headers:{origin:'https://qa.example.test','content-type':'application/json'},body:JSON.stringify(body)}));
 assert.equal((await post({action:'start',id:'a1',company:'X',organizationId:'44444444-4444-4444-8444-444444444444'})).status,403);assert.equal(started,null);
 assert.equal((await post({action:'start',id:'a2',company:'X',organizationId:org})).status,201);assert.equal(started.organizationId,org);
 assert.equal((await post({action:'start',id:'a3',company:'X'})).status,201);assert.equal(started.organizationId,null);
});
