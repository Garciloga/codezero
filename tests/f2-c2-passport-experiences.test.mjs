import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
import {loadTs} from './helpers/load-typescript.mjs';
import {attemptService} from '../lib/detroid/attempt-service.ts';
import {FIRST_CHAPTER} from '../lib/detroid/campaign.ts';
import {FIRST_CHAPTER_EVIDENCE_MAPPING as MAPPING} from '../lib/detroid/evidence-mapping.ts';
import {readOwnPassportExperiences,MAX_EXPERIENCE_PAGES} from '../lib/detroid/passport-experiences.ts';
const {supabaseAttemptRepository,personalAttemptAccess,supabaseAttemptLister}=loadTs('lib/detroid/supabase-attempt-repository.ts');

const owner='11111111-1111-4111-8111-111111111111',other='22222222-2222-4222-8222-222222222222';
const sql=await readFile(new URL('../supabase/local_qa_drafts/detroid_attempt_store.DRAFT.sql',import.meta.url),'utf8');
const steps=[['request','promise'],['commitment','check'],['review','recover']].map(([node,choice],i)=>({node,choice,reason:'Explico los datos, riesgos y comprobación.',confidence:70,assistance:'independent'}));
// Real DRAFT store + real adapters over PGlite (not remote Postgres/RLS/Auth).
async function fixture(){
 const db=new PGlite();
 await db.exec(`create role anon;create role authenticated;create role service_role bypassrls;create table public.profiles(id uuid primary key,status text not null);grant select,update on public.profiles to service_role;insert into public.profiles values('${owner}','active'),('${other}','active');`);
 await db.exec(sql);await db.exec('set role service_role');
 const rpc={async rpc(name,args){try{
  const q=name==='detroid_attempt_store'?['select public.detroid_attempt_store($1,$2,$3,$4,$5) as r',[args.p_actor,args.p_action,args.p_id,args.p_expected,args.p_attempt]]
   :['select public.list_detroid_attempts($1,$2,$3) as r',[args.p_actor,args.p_before_at,args.p_before_id]];
  const {rows}=await db.query(...q);return {data:rows[0].r,error:null};}catch(error){return {data:null,error:{code:error.code}};}}};
 const deps=user=>({repository:supabaseAttemptRepository(rpc,user),access:personalAttemptAccess,listAttempts:supabaseAttemptLister(rpc),
  scenario:async(id,v)=>id===FIRST_CHAPTER.id&&v===1?structuredClone(FIRST_CHAPTER):null,
  evidenceMapping:async(id,v)=>id===MAPPING.scenarioId&&v===MAPPING.scenarioVersion?structuredClone(MAPPING):null});
 async function play(user,id,n){const s=attemptService(deps(user)),actor={id:user,active:true};
  await s.start(actor,{id,ownerId:user,organizationId:null,scenarioId:FIRST_CHAPTER.id,scenarioVersion:1,company:'Empresa ficticia',revision:0,commands:[]});
  for(let i=0;i<n;i++)await s.submit(actor,id,i,{...steps[i],requestId:id+'-r'+i});}
 return {db,deps,play};
}

test('C2 finished own attempts become one practice experience per case family; unfinished are skipped',async()=>{
 const f=await fixture();
 try{
  await f.play(owner,'a1',3);await f.play(owner,'a2',3);await f.play(owner,'a3',1);await f.play(other,'b1',3);
  const r=await readOwnPassportExperiences({id:owner,active:true},null,f.deps(owner));
  assert.equal(r.supported,true);assert.equal(r.truncated,false);assert.deepEqual(r.skipped,{not_finished:1});
  assert.equal(r.experiences.length,1);const e=r.experiences[0];
  assert.equal(e.attempts,2,'repeats of the same family are not independent');assert.equal(e.scenario,'account-in-risk@1');
  assert.equal(e.stage,'practice_pending_review');assert.equal(e.grantsValidatedCompetency,false);assert.equal(e.grantsCertificate,false);
  const text=JSON.stringify(r);for(const leak of ['b1',other,'reason','choice','Explico'])assert.ok(!text.includes(leak),leak);
 }finally{await f.db.close();}
});
test('C2 inactive profile is denied by the live store check; organization context is unsupported, not empty',async()=>{
 const f=await fixture();
 try{
  await f.play(owner,'a1',3);
  await f.db.exec(`reset role;update public.profiles set status='inactive' where id='${owner}';set role service_role`);
  await assert.rejects(readOwnPassportExperiences({id:owner,active:true},null,f.deps(owner)),/FORBIDDEN/);
  await assert.rejects(readOwnPassportExperiences({id:owner,active:false},null,f.deps(owner)),/FORBIDDEN/);
  const org=await readOwnPassportExperiences({id:other,active:true},'org-1',f.deps(other));
  assert.equal(org.supported,false);assert.deepEqual(org.experiences,[]);
 }finally{await f.db.close();}
});
test('C2 versions without an approved mapping are skipped and pagination is bounded',async()=>{
 const rows=Array.from({length:10},(_,i)=>({id:'x'+i,scenarioId:'account-in-risk',scenarioVersion:1,company:'E',revision:3,createdAt:'2026-10-01T00:00:00.000000Z',updatedAt:'2026-10-01T00:00:00.000000Z'}));
 let calls=0;
 const deps={listAttempts:async()=>{calls++;return {attempts:rows,nextCursor:'2026-10-01T00:00:00.000000Z~x9'};},
  repository:{read:async id=>({id,ownerId:owner,organizationId:null,scenarioId:'account-in-risk',scenarioVersion:1,company:'E',revision:0,commands:[]})},
  scenario:async()=>structuredClone(FIRST_CHAPTER),evidenceMapping:async()=>null};
 const r=await readOwnPassportExperiences({id:owner,active:true},null,deps);
 assert.equal(calls,MAX_EXPERIENCE_PAGES);assert.equal(r.truncated,true);assert.equal(r.skipped.no_mapping,10*MAX_EXPERIENCE_PAGES);
 const foreign=await readOwnPassportExperiences({id:owner,active:true},null,{...deps,listAttempts:async()=>({attempts:rows.slice(0,1),nextCursor:null}),
  repository:{read:async id=>({id,ownerId:other,organizationId:null,scenarioId:'account-in-risk',scenarioVersion:1,company:'E',revision:0,commands:[]})}});
 assert.deepEqual(foreign.skipped,{not_owned:1});
});
test('C2 component: four locales, no commands, hidden when empty, explicit when unsupported',async()=>{
 const {readFileSync}=await import('node:fs');const {createRequire}=await import('node:module');const React=(await import('react')).default;
 const {renderToStaticMarkup}=await import('react-dom/server');const ts=(await import('typescript')).default;
 const {LANGUAGE_TAGS}=await import('../lib/localization/shared.ts');const L=await import('../lib/localization/competency-provenance.ts');
 const exports={},require=createRequire(import.meta.url);
 const code=ts.transpileModule(readFileSync('app/components/enterprise/competency-detroid-experiences.tsx','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX}}).outputText;
 new Function('require','exports',code)(n=>n.endsWith('.css')?{}:n==='../../../lib/localization/shared'?{LANGUAGE_TAGS}:n==='../../../lib/localization/competency-provenance'?L:require(n),exports);
 const C=exports.default,exp={independentKey:'k',scenario:'account-in-risk@1',attempts:2,competencies:['diagnosis','planning'],criteria:['a','b'],stage:'practice_pending_review',grantsValidatedCompetency:false,grantsCertificate:false};
 for(const locale of ['es','en','pt','fr']){const t=L.competencyIntelligenceCopy(locale).experiences;
  const html=renderToStaticMarkup(React.createElement(C,{locale,result:{supported:true,experiences:[exp],skipped:{},truncated:true}}));
  assert.ok(html.includes(t.intro)&&html.includes(t.stage)&&html.includes(t.truncated));}
 assert.equal(renderToStaticMarkup(React.createElement(C,{locale:'es',result:{supported:true,experiences:[],skipped:{},truncated:false}})),'');
 assert.ok(renderToStaticMarkup(React.createElement(C,{locale:'es',result:{supported:false,experiences:[],skipped:{},truncated:false}})).includes(L.competencyIntelligenceCopy('es').experiences.unsupported));
});
