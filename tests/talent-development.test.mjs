import test from 'node:test';
import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
// Legacy Academy modules use bundler-style extensionless TS imports. Resolve them
// only in this test process; production still uses the unchanged Next resolver.
registerHooks({resolve(specifier,context,next){
 try{return next(specifier,context);}catch(error){
  if(specifier.startsWith('.')&&!/\.[a-z]+$/.test(specifier))return next(specifier+'.ts',context);
  throw error;
 }
}});
const {developmentEnabled,dueOn,progression,evolution,mobilityFit,outcomes,positionAt}=await import('../lib/talent/development/model.ts');
const {DEFAULT_JOB_PROFILES}=await import('../lib/competency-matrix.ts');
const bridge={id:'b',organization_id:'a',placement_id:'p',user_id:'u',position_key:'customer_success',start_date:'2026-01-01',state:'active',skills_shared:false,mobility_shared:false,accepted_at:'2026-01-02',version:2};
const profile=DEFAULT_JOB_PROFILES.find(p=>p.position_key==='customer_success');
const evidence=(id,org='a',user='u')=>({id,user_id:user,organization_id:org,activity_key:id,independent_key:id,kind:'project',competency_scores:{communication:3},assistance:'independent',review_source:'manager',observed_at:'2026-01-10T12:00:00Z',critical_errors:[]});
const review=(phase,extra={})=>({id:'r'+phase,bridge_id:'b',phase,retained:true,adaptation:'on_track',source:'observed',recorded_at:'2026-04-05',next_review_on:'2026-05-01',summary:'Acordado',...extra});

test('posthire defaults off; org + global opt-in and kill switch; never production',()=>{
 const flags=[{flag:'talent.core',enabled:true},{flag:'talent.outcomes',enabled:true}];
 assert.equal(developmentEnabled({},flags),false);
 const env={TALENT_ENABLED:'1',TALENT_POSTHIRE_ENABLED:'1',CODEZERO_WORKSPACE_SANDBOX:'1',CODEZERO_ENVIRONMENT:'sandbox',CODEZERO_SANDBOX_PROJECT_REF:'local',NEXT_PUBLIC_SUPABASE_URL:'http://127.0.0.1:54321'};
 assert.equal(developmentEnabled(env,flags),true);
 assert.equal(developmentEnabled({...env,VERCEL_ENV:'production'},flags),false);
 assert.equal(developmentEnabled({...env,NEXT_PUBLIC_SUPABASE_URL:'https://kwfzhpapvpdatdfwhouf.supabase.co'},flags),false);
 assert.equal(developmentEnabled({...env,TALENT_FLAGS_DISABLED:'talent.outcomes'},flags),false);
 assert.equal(developmentEnabled(env,[]),false);
});
test('30/60/90 schedules cross leap/month boundaries without awarding completion',()=>{
 assert.equal(dueOn('2024-02-01',30),'2024-03-02');
 assert.throws(()=>dueOn('2026-02-30',30));
 const p=progression(bridge,[review(30)],{confirmed:[],mastered_skills:[],has_plan:false},'2026-03-02');
 assert.deepEqual(p.map(r=>r.status),['reviewed','due','scheduled']);
 assert.equal(p[0].milestones.filter(m=>m.done).length,0);
});
test('canonical competencies and passport reuse only scoped evidence; courses do not imply competence',()=>{
 const now=new Date('2026-02-01');
 const view=evolution([evidence('1'),evidence('2'),evidence('3'),evidence('private','b'),evidence('personal',null),evidence('other','a','other')],profile,{organizationId:'a',userId:'u'},now);
 const c=view.competencies.find(c=>c.key==='communication');
 assert.equal(c.level,3);assert.equal(c.count,3);assert.equal(c.status.key,'demonstrated');
 const empty=evolution([],profile,{organizationId:'a',userId:'u'},now);
 assert.equal(empty.competencies.find(c=>c.key==='communication').level,0);
 assert.ok(empty.proposals.every(p=>p.activities.length));
 assert.equal(mobilityFit(view).decision,'human_review_required');
 assert.ok(!JSON.stringify(view).includes('private'));
});
test('temporal career history keeps initial position, same-day ordering and future boundary',()=>{
 const events=[{bridge_id:'b',kind:'invited',position_key:'customer_support',effective_on:'2026-01-01',version:1},
 {bridge_id:'b',kind:'position_changed',position_key:'customer_success',effective_on:'2026-02-01',version:3},
 {bridge_id:'b',kind:'promoted',position_key:'account_manager',effective_on:'2026-02-01',version:4},
 {bridge_id:'other',kind:'promoted',position_key:'developer',effective_on:'2026-01-01',version:99}];
 assert.equal(positionAt(events,'b','2025-12-31'),null);
 assert.equal(positionAt(events,'b','2026-01-31'),'customer_support');
 assert.equal(positionAt(events,'b','2026-02-01'),'account_manager');
});
test('retention denominator excludes missing, future, unaccepted and self-reported results',()=>{
 const bridges=[bridge,{...bridge,id:'c'},{...bridge,id:'d'},{...bridge,id:'future',start_date:'2026-12-01'},{...bridge,id:'invited',accepted_at:null}];
 const reviews=[review(30),review(30,{bridge_id:'c',source:'self_reported'}),review(30,{source:'self_reported'})];
 const row=outcomes(bridges,reviews,'2026-03-01')[0];
 assert.deepEqual(row,{phase:30,eligible:3,observed:1,selfReported:1,missing:1,retained:1,retentionRate:1,needsSupport:0});
 assert.equal(outcomes([bridge],[],'2026-03-01')[0].retentionRate,null);
});

const {readLearningProjection}=await import('../lib/talent/development/learning-adapter.ts');
test('privacy adapter does not read education without consent and existing RLS authorization',async()=>{
 let reads=0;
 const actor={userId:'manager',organizationId:'a',owner:true};
 const b={...bridge,profile_version:1};
 const person=async()=>{reads++;return {evidence:[evidence('1')],profiles:[profile]};};
 assert.equal(await readLearningProjection(actor,{bridge:async()=>b,person}),null);
 assert.equal(reads,0);
 const permitted={...b,skills_shared:true,mobility_shared:false};
 assert.equal(await readLearningProjection(actor,{bridge:async()=>permitted,person},'account_manager'),null);
 assert.equal(reads,0);
 assert.equal(await readLearningProjection(actor,{bridge:async()=>permitted,person:async()=>null}),null);
 const view=await readLearningProjection(actor,{bridge:async()=>permitted,person});
 assert.equal(view.self,false);assert.ok(view.view.competencies.length);
 assert.equal('evidence' in view,false);
 assert.equal(await readLearningProjection({...actor,organizationId:'other'},{bridge:async()=>permitted,person}),null);
});
test('revocation during canonical evidence read discards the result',async()=>{
 const actor={userId:'manager',organizationId:'a',owner:true};
 let calls=0;
 const permitted={...bridge,profile_version:1,skills_shared:true,mobility_shared:true};
 const result=await readLearningProjection(actor,{
  bridge:async()=>++calls===1?permitted:{...permitted,state:'withdrawn',version:permitted.version+1},
  person:async()=>({evidence:[evidence('1')],profiles:[profile]}),
 });
 assert.equal(result,null);assert.equal(calls,2);
});
