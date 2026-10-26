import test from 'node:test';
import assert from 'node:assert/strict';
import {passportTimeline,passportEvolution,passportKinds,passportExport} from '../lib/passport-timeline.ts';
const now=new Date('2026-10-26T12:00:00Z');
const ev=(id,o={})=>({id,user_id:'u',organization_id:null,activity_key:'course-'+id,independent_key:'case-'+id,kind:'deliverable',competency_scores:{planning:2},assistance:'independent',review_source:'manager',observed_at:'2026-09-01T00:00:00Z',critical_errors:[],...o});
test('timeline keeps reviewed, error-free, past evidence; one entry per case (latest correction)',()=>{
 const t=passportTimeline([ev('a'),ev('self',{review_source:'self'}),ev('auto',{review_source:'auto'}),ev('bad',{critical_errors:['data_exposure']}),ev('future',{observed_at:'2027-01-01T00:00:00Z'}),
  ev('d1',{activity_key:'detroid-cs-am-renewal-adoption',independent_key:'detroid-cs-am-renewal-adoption',competency_scores:{planning:2}}),
  ev('d2',{activity_key:'detroid-cs-am-renewal-adoption',independent_key:'detroid-cs-am-renewal-adoption',competency_scores:{planning:3},observed_at:'2026-09-05T00:00:00Z',review_source:'admin'})],now);
 assert.deepEqual(t.map(e=>e.id),['d2','a']);assert.equal(t[0].source,'detroid');assert.equal(t[0].scores.planning,3);
});
test('evolution needs two different reviewed cases; repeats of one case are insufficient',()=>{
 const same=passportEvolution(passportTimeline([ev('a',{independent_key:'x'}),ev('b',{independent_key:'x',observed_at:'2026-10-01T00:00:00Z',competency_scores:{planning:3}})],now));
 assert.equal(same.find(r=>r.key==='planning').state,'insufficient');
 const two=passportEvolution(passportTimeline([ev('a'),ev('b',{observed_at:'2026-10-01T00:00:00Z',competency_scores:{planning:3}})],now)).find(r=>r.key==='planning');
 assert.deepEqual([two.state,two.first,two.latest,two.from,two.to],['comparable',2,3,'2026-09-01','2026-10-01']);
});
test('practice, reviewed evidence and certificates are counted separately',()=>{
 assert.deepEqual(passportKinds([ev('a'),ev('s',{review_source:'self'}),ev('o',{review_source:'auto',independent_key:'case-s'})],2,now),{practice:1,reviewed:1,certificates:2});
 assert.deepEqual(passportKinds([],null,now),{practice:0,reviewed:0,certificates:null});
});
test('export: consent required, company evidence only when chosen, no reviewer identity or feedback, levels only when backed',()=>{
 const evidence=[ev('p1'),ev('p2'),ev('p3'),ev('c1',{organization_id:'org',feedback:'nota privada',activity_key:'detroid-x',independent_key:'detroid-x'})];
 const base={name:'Ana',now,competencies:[{key:'planning',level:2,count:4},{key:'data',level:3,count:1}],evidence,certificates:[{title:'CS',issued_at:'2026-08-01T00:00:00Z'}]};
 assert.throws(()=>passportExport({...base,consent:false,includeCompany:false}),/CONSENT_REQUIRED/);
 const personal=passportExport({...base,consent:true,includeCompany:false});
 assert.equal(personal.scope,'personal');assert.ok(personal.timeline.every(t=>t.context==='personal'));assert.equal(personal.timeline.length,3);
 assert.deepEqual(personal.competencies.map(c=>[c.key,c.reviewedCases]),[['planning',3]]);
 const all=passportExport({...base,consent:true,includeCompany:true});assert.equal(all.timeline.length,4);
 const text=JSON.stringify(all);assert.doesNotMatch(text,/nota privada|reviewed_by|"id"|user_id|organization_id|"org"/);
 assert.deepEqual(all.certificates,[{title:'CS',issuedAt:'2026-08-01'}]);
});

import {loadTs} from './helpers/load-typescript.mjs';
test('export route: consent, own session, company only when chosen, private download headers',async()=>{
 const calls=[];const ev=(id,org)=>({id,user_id:'u',organization_id:org,activity_key:'a'+id,independent_key:'k'+id,kind:'deliverable',competency_scores:{planning:3},assistance:'independent',review_source:'manager',observed_at:'2026-09-01T00:00:00Z',critical_errors:[]});
 const person=org=>({evidence:org?[ev('c',org),{...ev('x',org),user_id:'other'}]:[ev('p',null)],summary:{competencies:[]}});
 const route=loadTs('app/api/pasaporte/export/route.ts',{
  '../../../../lib/organization-server':{accountNavigation:async()=>({user:{id:'u'},profile:{full_name:'Ana'},organization:{organization_id:'org'}})},
  '../../../../lib/role-training-server':{roleTrainingEnabled:()=>true,trainingPerson:async(u,org)=>(calls.push(org),person(org))},
  '../../../../lib/supabase-server':{createServerSupabase:async()=>({from:()=>({select:()=>({eq:()=>({limit:async()=>({data:[],error:null})})})})})},
  '../../../../lib/bounded-form':{boundedForm:async req=>new URLSearchParams(await req.text())},
  '../../../../lib/workspace-sandbox':{trustedWorkspaceMutation:()=>true},
  '../../../../lib/rate-limit':{consumeRateLimit:async()=>({allowed:true})},
  '../../../../lib/support-session':{supportSession:async()=>null},
 });
 const post=body=>route.POST(new Request('https://qa.example.test/api/pasaporte/export',{method:'POST',body}));
 assert.equal((await post('')).status,400);assert.deepEqual(calls,[]);
 let res=await post('consent=1');assert.equal(res.status,200);assert.match(res.headers.get('content-disposition'),/attachment/);assert.equal(res.headers.get('cache-control'),'private, no-store');
 let json=JSON.parse(await res.text());assert.equal(json.scope,'personal');assert.equal(json.timeline.length,1);assert.deepEqual(calls,[null]);
 res=await post('consent=1&include_company=1');json=JSON.parse(await res.text());
 assert.equal(json.scope,'personal_and_company');assert.equal(json.timeline.length,2); // another user's row is dropped
 assert.doesNotMatch(JSON.stringify(json),/"org"|user_id|"id":/);
});
