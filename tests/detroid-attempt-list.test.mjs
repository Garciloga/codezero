import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createRequire} from 'node:module';
import ts from 'typescript';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {PGlite} from '@electric-sql/pglite';
import {loadTs} from './helpers/load-typescript.mjs';
import {attemptService} from '../lib/detroid/attempt-service.ts';
import {FIRST_CHAPTER} from '../lib/detroid/campaign.ts';
import {attemptListCursor,validAttemptList} from '../lib/detroid/attempt-list.ts';
import {readAttempts} from '../lib/detroid/client.ts';
import {detroidAttemptsCopy} from '../lib/localization/detroid-attempts.ts';
const {supabaseAttemptRepository,personalAttemptAccess,supabaseAttemptLister}=loadTs('lib/detroid/supabase-attempt-repository.ts');
const owner='11111111-1111-4111-8111-111111111111',outsider='22222222-2222-4222-8222-222222222222',actor={id:owner,active:true};
async function fixture(){
 const db=new PGlite();await db.exec(`create role anon;create role authenticated;create role service_role bypassrls;create table public.profiles(id uuid primary key,status text not null);grant select,update on public.profiles to service_role;insert into public.profiles values('${owner}','active'),('${outsider}','active');`);
 await db.exec(fs.readFileSync('supabase/migrations/20261028045100_detroid_attempt_store.sql','utf8'));await db.exec('set role service_role');return db;
}
function client(db){return {async rpc(name,a){
 const map={list_detroid_attempts:['select public.list_detroid_attempts($1,$2,$3) result',[a.p_actor,a.p_before_at,a.p_before_id]],detroid_attempt_store:['select public.detroid_attempt_store($1,$2,$3,$4,$5) result',[a.p_actor,a.p_action,a.p_id,a.p_expected,a.p_attempt]]};
 try{const [sql,params]=map[name];return {data:(await db.query(sql,params)).rows[0].result,error:null};}catch(e){return {data:null,error:{code:e.code}};}
}};}
function service(db){const c=client(db);return attemptService({repository:supabaseAttemptRepository(c,owner),access:personalAttemptAccess,listAttempts:supabaseAttemptLister(c),scenario:async(id,version)=>id===FIRST_CHAPTER.id&&version===1?FIRST_CHAPTER:null});}
async function start(s,id='saved'){return s.start(actor,{id,company:'Horizonte',organizationId:null,scenarioId:FIRST_CHAPTER.id,scenarioVersion:1});}

test('personal index returns metadata only and a new service resumes through fresh authorization',async()=>{
 const db=await fixture();try{
  const s=service(db);assert.deepEqual(await s.attempts(actor),{attempts:[],nextCursor:null});await start(s);
  await s.submit(actor,'saved',0,{requestId:'r1',node:'request',choice:'promise',reason:'Esta justificación privada no debe aparecer en la lista.',confidence:70,assistance:'independent'});
  const page=await s.attempts(actor);assert.equal(page.attempts.length,1);assert.equal(page.attempts[0].available,true);assert.equal(page.attempts[0].revision,1);
  assert.ok(!JSON.stringify(page).includes('justificación'));assert.ok(!JSON.stringify(page).includes(owner));assert.ok(!Object.hasOwn(page.attempts[0],'commands'));
  const fresh=service(db);assert.equal((await fresh.resume(actor,page.attempts[0].id)).node,'commitment');
  await db.query('update public.profiles set status=$1 where id=$2',['inactive',owner]);await assert.rejects(()=>fresh.resume(actor,'saved'),/FORBIDDEN/);await assert.rejects(()=>fresh.attempts(actor),/FORBIDDEN/);
 }finally{await db.close();}
});
test('creation pagination preserves ties and microseconds across renaming and newly created attempts',async()=>{
 const db=await fixture();try{
  await db.query("insert into codezero_private.detroid_attempts(id,owner_id,scenario_id,scenario_version,company,created_at) select 'attempt-'||lpad(n::text,2,'0'),$1,'account-in-risk',1,'Caso '||n,date_trunc('second',now()-interval '1 day')+interval '0.123456 seconds' from generate_series(1,13)n",[owner]);
  await db.query("update codezero_private.detroid_attempts set created_at=created_at-interval '1 microsecond' where id='attempt-01'");
  const ids=(await db.query('select id from codezero_private.detroid_attempts where owner_id=$1 order by created_at desc,id desc',[owner])).rows.map(r=>r.id);
  const s=service(db),first=await s.attempts(actor);assert.equal(first.attempts.length,10);assert.ok(first.nextCursor.includes('.123456Z~'));
  await s.rename(actor,ids.at(-1),0,'Nombre nuevo');await start(s,'new-attempt');
  const second=await s.attempts(actor,first.nextCursor);assert.equal(second.attempts.length,3);assert.equal(second.nextCursor,null);assert.equal(second.attempts.at(-1).company,'Nombre nuevo');
  assert.deepEqual([...first.attempts,...second.attempts].map(a=>a.id),ids);assert.equal((await s.attempts(actor)).attempts[0].id,'new-attempt');
 }finally{await db.close();}
});
test('index isolates owners, denies direct client roles and labels unsupported scenarios without a resume link',async()=>{
 const db=await fixture();try{
  await start(service(db));await db.query("insert into codezero_private.detroid_attempts(id,owner_id,scenario_id,scenario_version,company) values('foreign',$1,'account-in-risk',1,'Privada'),('future',$2,'future-case',2,'Caso futuro')",[outsider,owner]);
  const page=await service(db).attempts(actor);assert.ok(!page.attempts.some(a=>a.id==='foreign'));assert.equal(page.attempts.find(a=>a.id==='future').available,false);
  await db.exec('reset role');for(const role of ['anon','authenticated']){await db.exec('set role '+role);await assert.rejects(()=>db.query('select public.list_detroid_attempts($1)',[owner]),e=>e.code==='42501');await db.exec('reset role');}
 }finally{await db.close();}
 const missing=supabaseAttemptLister({rpc:async()=>({data:null,error:{code:'42883'}})});await assert.rejects(()=>missing(actor,null),/ATTEMPT_LIST_UNAVAILABLE/);
});
test('HTTP list rejects actor selectors and malformed cursors and keeps its metadata response private',async()=>{
 const db=await fixture();try{
  const s=service(db);await start(s);let signed=true;
  const routes=loadTs('app/api/detroid/route.ts',{
   '../../../lib/detroid/server':{detroidEnabled:()=>true,personalDetroidSession:async()=>signed?{actor,service:s}:null},
   '../../../lib/rate-limit':{consumeRateLimit:async()=>({allowed:true})},
  });
  const get=query=>routes.GET(new Request('https://qa.example.test/api/detroid?'+query));
  const response=await get('view=attempts');assert.equal(response.status,200);assert.equal(response.headers.get('cache-control'),'private, no-store');assert.equal((await response.json()).attempts[0].id,'saved');
  for(const query of ['view=attempts&id=saved','view=attempts&user_id='+outsider,'view=attempts&before=bad','view=attempts&before=&before=','view=attempts&view=attempts'])assert.equal((await get(query)).status,400);
  signed=false;assert.equal((await get('view=attempts')).status,401);
 }finally{await db.close();}
});
const item={id:'saved',scenarioId:FIRST_CHAPTER.id,scenarioVersion:1,company:'Horizonte',revision:1,createdAt:'2026-10-26T12:00:00.123456Z',updatedAt:'2026-10-26T13:00:00.654321Z',available:true};
test('client rejects malformed or looping pages and keeps empty success distinct from service failure',async()=>{
 const page={attempts:[item],nextCursor:null};assert.equal(validAttemptList(page,true),true);
 const cursor=item.createdAt+'~'+item.id;assert.deepEqual(attemptListCursor(cursor),{at:item.createdAt,id:item.id});
 assert.equal(attemptListCursor('2026-02-30T12:00:00Z~saved'),null);
 const urls=[];let failed=true;const fetcher=async(url,init)=>{urls.push(url);assert.equal(init.cache,'no-store');assert.equal(init.credentials,'same-origin');if(failed){failed=false;return Response.json({}, {status:503});}return Response.json(page);};
 await assert.rejects(readAttempts(cursor,undefined,fetcher),e=>e.problem==='retry');assert.deepEqual(await readAttempts(cursor,undefined,fetcher),page);assert.equal(urls[0],urls[1]);assert.equal(new URL(urls[0],'https://test').searchParams.get('before'),cursor);
 for(const value of [{attempts:[{...item,ownerId:owner}],nextCursor:null},{...page,attempts:[item,item]},{...page,attempts:[{...item,available:undefined}]},{...page,nextCursor:cursor},{...page,attempts:Array(11).fill(item)}])await assert.rejects(readAttempts(null,undefined,async()=>Response.json(value)),e=>e.problem==='retry');
 const ten=Array.from({length:10},(_,i)=>({...item,id:'id-'+i})),last=ten.at(-1),loop=last.createdAt+'~'+last.id;
 await assert.rejects(readAttempts(loop,undefined,async()=>Response.json({attempts:ten,nextCursor:loop})),e=>e.problem==='retry');
 assert.deepEqual(await readAttempts(null,undefined,async()=>Response.json({attempts:[],nextCursor:null})),{attempts:[],nextCursor:null});
 await assert.rejects(readAttempts(null,undefined,async()=>Response.json({}, {status:401})),e=>e.problem==='access');
});
test('records render local resume links, current attempt, dates and unavailable versions in all four languages',()=>{
 const require=createRequire(import.meta.url),exports={};new Function('require','exports',ts.transpileModule(fs.readFileSync('app/components/detroid-attempt-records.tsx','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX}}).outputText)(require,exports);
 for(const locale of ['es','en','pt','fr']){
  const t=detroidAttemptsCopy(locale),html=renderToStaticMarkup(React.createElement(exports.default,{attempts:[{...item,company:'<script>unsafe()</script>'},{...item,id:'unavailable',available:false}],currentId:item.id,locale,copy:t}));
  for(const text of [t.current,t.unavailable,t.created,t.updated,'aria-current="page"','href="/detroid?attempt=saved"','&lt;script&gt;'])assert.ok(html.includes(text),locale+': '+text);
  assert.ok(!html.includes('<script>'));assert.ok(!html.includes('href="/detroid?attempt=unavailable"'));assert.ok(!html.includes('revision'));
 }
});
