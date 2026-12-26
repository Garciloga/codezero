import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import ts from 'typescript';
import * as push from '../lib/mobile-push.ts';
let saved,queryFailed=false;
const query={select:()=>query,eq:()=>query,is:()=>query,maybeSingle:async()=>({data:{push_categories:['assignment','review']},error:queryFailed?{}:null})};
globalThis.__studyPush={...push,mobilePushEnabled:()=>true,observeOperation:(_kind,fn)=>fn,reply:(v,status=200)=>Response.json(v,{status}),
 mobileJson:async req=>({body:await req.json(),session:{user:{id:'actor'},supabase:{from:()=>query}}}),
 createAdminSupabase:()=>({rpc:async(name,args)=>{saved=args;return {error:null};}})};
const source=readFileSync(new URL('../app/api/mobile/push/route.ts',import.meta.url),'utf8').replace(/^import .*;\n/gm,'');
const js=ts.transpile(`const {${Object.keys(globalThis.__studyPush).join(',')}}=globalThis.__studyPush;\n`+source,{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ES2022});
const route=await import('data:text/javascript;base64,'+Buffer.from(js).toString('base64'));
const body={platform:'android',installationId:'a'.repeat(24),token:'b'.repeat(40),categories:['study'],preserveCategories:true};
const post=b=>route.POST(new Request('https://test/api/mobile/push',{method:'POST',body:JSON.stringify(b)}));
test('study opt-in preserves other installation consent and fails closed on read errors',async()=>{
 assert.equal((await post(body)).status,200);assert.deepEqual(saved.p_categories,['assignment','review','study']);
 assert.equal((await post({...body,categories:['news']})).status,400);
 queryFailed=true;assert.equal((await post(body)).status,503);
 delete globalThis.__studyPush;
});
test('smart study pushes are data only with a bounded lifetime and exact internal kind',()=>{
 const message=push.fcmMessage('t'.repeat(40),'study','/mobile?studyKind=risk').message;
 assert.equal(message.data.studyKind,'risk');assert.equal(message.android.ttl,'900s');assert.equal(message.notification,undefined);
 assert.equal(push.fcmMessage('t'.repeat(40),'study','//evil?studyKind=risk').message.data.studyKind,undefined);
});
test('dispatcher rechecks due state before any provider request and retains transport errors for retry',async()=>{
 let allowed=false,error=false,fetches=0,finished=[];
 globalThis.__studyDispatch={...push,studyKind:href=>href.endsWith('risk')?'risk':null,studyRemindersEnabled:()=>true,mobilePushEnabled:()=>true,fcmConfigured:()=>true,apnsConfigured:()=>false};
 const source=readFileSync(new URL('../lib/mobile-push-server.ts',import.meta.url),'utf8').replace(/^import .*;\n/gm,'');
 const js=ts.transpile(`const {${Object.keys(globalThis.__studyDispatch).join(',')}}=globalThis.__studyDispatch;\n`+source,{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ES2022});
 const {dispatchMobilePush}=await import('data:text/javascript;base64,'+Buffer.from(js).toString('base64'));
 const admin={rpc:async(name,args)=>{
  if(name==='mobile_push_claim')return {data:[{id:'row',lease:'lease',platform:'android',push_token:'not-a-real-token',category:'study',href:'/mobile?studyKind=risk'}]};
  if(name==='mobile_study_delivery_allowed')return {data:allowed,error:error?{}:null};
  if(name==='mobile_push_finish')finished.push(args);
  return {data:null,error:null};
 }};
 const fetcher=async()=>{fetches++;throw Error('No network allowed in this test');};
 await dispatchMobilePush(admin,fetcher);assert.equal(fetches,0);assert.equal(finished[0].p_error,'STUDY_NO_LONGER_DUE');assert.equal(finished[0].p_retryable,false);
 error=true;await dispatchMobilePush(admin,fetcher);assert.equal(fetches,0);assert.equal(finished[1].p_error,'STUDY_RECHECK_FAILED');assert.equal(finished[1].p_retryable,true);
 delete globalThis.__studyDispatch;
});
