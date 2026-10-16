import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {invitationCallbackResponse} from '../lib/identity-access/invitation-callback-response.mjs';
const require=createRequire(import.meta.url);
const ts=require('typescript');
const ID='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const BASE='https://untrusted.example/auth/invite?invitation_id='+ID+'&token_hash=private_token_123';

function loadedRoute({enabled=true,failed=false,throws=false}={}) {
  const source=readFileSync(new URL('../app/auth/invite/route.ts',import.meta.url),'utf8');
  const compiled=ts.transpileModule(source,{reportDiagnostics:true,compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}});
  assert.deepEqual(compiled.diagnostics??[],[]);
  let sdkCalls=0, queried=0;
  const ex={};
  new Function('require','exports',compiled.outputText)(name=>{
    if(name.endsWith('/lib/supabase-server'))return {createServerSupabase:async()=>{sdkCalls++;if(throws)throw Error('private');return {auth:{verifyOtp:async args=>{queried++;assert.deepEqual(args,{token_hash:'private_token_123',type:'invite'});return {error:failed?{message:'secret'}:null};}}};}};
    if(name.endsWith('/lib/workspace-sandbox'))return {workspaceSandboxEnabled:()=>enabled,isUuid:v=>typeof v==='string'&&/^[0-9a-f-]{36}$/.test(v)};
    if(name.endsWith('/lib/identity-access/invitation-callback-response.mjs'))return {invitationCallbackResponse};
    throw Error('Unexpected import '+name);
  },ex);
  return {GET:ex.GET,counts:()=>({sdkCalls,queried})};
}
async function withAppUrl(appUrl,fn){
  const old=process.env.NEXT_PUBLIC_APP_URL;
  if(appUrl===undefined)delete process.env.NEXT_PUBLIC_APP_URL;
  else process.env.NEXT_PUBLIC_APP_URL=appUrl;
  try{return await fn();}finally{if(old===undefined)delete process.env.NEXT_PUBLIC_APP_URL;else process.env.NEXT_PUBLIC_APP_URL=old;}
}

test('invite URL redirects to fixed canonical origin without OTP token, including error state',()=>{
  for(const ok of [true,false]){
    const r=invitationCallbackResponse(BASE,ID,ok,'https://app.example/');
    assert.equal(r.status,303);
    assert.equal(r.headers.get('location'),ok?'https://app.example/teams/join?id='+ID:'https://app.example/teams?result=invite_failed');
    assert.equal(r.headers.get('referrer-policy'),'no-referrer');
    for(const secret of ['private_token_123','token_hash','untrusted.example'])assert.equal(r.headers.get('location').includes(secret),false);
  }
});
test('a missing canonical origin on a remote request blocks OTP consumption',async()=>withAppUrl(undefined,async()=>{
  const r=loadedRoute();const response=await r.GET(new Request(BASE));
  assert.equal(response.status,503);assert.equal(response.headers.get('location'),null);
  assert.deepEqual(r.counts(),{sdkCalls:0,queried:0});
}));
test('configured origin exchanges OTP then redirects to the intended organization invitation',async()=>withAppUrl('https://app.example/',async()=>{
  const r=loadedRoute();const response=await r.GET(new Request(BASE));
  assert.equal(response.status,303);assert.equal(response.headers.get('location'),'https://app.example/teams/join?id='+ID);
  assert.deepEqual(r.counts(),{sdkCalls:1,queried:1});
}));
test('an invalid or unavailable token redirects to generic failure without exposing errors',async()=>withAppUrl('https://app.example/',async()=>{
  for(const opts of [{failed:true},{throws:true}]){
    const r=loadedRoute(opts),res=await r.GET(new Request(BASE));
    assert.equal(res.status,303);assert.equal(res.headers.get('location'),'https://app.example/teams?result=invite_failed');
  }
}));
test('malformed or repeated identifiers and secret-bearing parameters never consume OTP',async()=>withAppUrl('https://app.example/',async()=>{
  for(const url of [BASE+'&invitation_id='+ID,BASE+'&token_hash=other',BASE+'&access_token=secret',
    BASE.replace(ID,'bad'),BASE.replace('private_token_123','bad%20token'),BASE.replace('private_token_123','')]) {
    const r=loadedRoute();assert.equal((await r.GET(new Request(url))).status,400,url);
    assert.equal(r.counts().sdkCalls,0);
  }
}));
test('disabled sandbox cannot verify tokens',async()=>withAppUrl('https://app.example/',async()=>{
  const r=loadedRoute({enabled:false}),res=await r.GET(new Request(BASE));
  assert.equal(res.status,404);assert.equal(r.counts().sdkCalls,0);
}));
test('localhost-only fallback allows local sandbox flows without public URL configuration',async()=>withAppUrl(undefined,async()=>{
  const r=loadedRoute();const local=BASE.replace('https://untrusted.example','http://localhost:3000');
  const res=await r.GET(new Request(local));
  assert.equal(res.status,303);assert.equal(res.headers.get('location'),'http://localhost:3000/teams/join?id='+ID);
  assert.equal(r.counts().sdkCalls,1);
}));
