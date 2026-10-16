import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),ts=require('typescript');
const file=new URL('../app/api/identity-access/organizations/select/route.ts',import.meta.url);
const output=ts.transpileModule(readFileSync(file,'utf8'),{reportDiagnostics:true,
  compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}});
assert.deepEqual(output.diagnostics??[],[]);
const ACTOR='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',ORG='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const verified={id:ACTOR,email_confirmed_at:'2026-10-16T12:00:00Z',is_anonymous:false};
function harness({user=verified,dataNull=false,error=null,originAllowed=true,enabled=true,decision=204}={}){
  const calls={auth:0,checks:0,cookies:[],verify:0};
  const client={auth:{getUser:async()=>{calls.auth++;return {data:dataNull?null:{user},error}}}};
  class FakeNextResponse extends Response {cookies={set:(...args)=>calls.cookies.push(args)};}
  const exports={};
  new Function('require','exports',output.outputText)(name=>{
    if(name==='next/server')return {NextResponse:FakeNextResponse};
    if(name.includes('supabase-server'))return {createServerSupabase:async()=>client};
    if(name.includes('workspace-sandbox'))return {workspaceEnabled:()=>enabled};
    if(name.includes('bounded-form'))return {boundedForm:async r=>r.formData()};
    if(name.includes('session-security'))return {isSameOriginMutation:()=>originAllowed};
    if(name.includes('organization-selection'))return {ORGANIZATION_CONTEXT_COOKIE:'codezero_organization',
      authorizeOrganizationSelection:async(c,actor,org)=>{calls.checks++;assert.equal(c,client);
        assert.equal(actor,ACTOR);assert.equal(org,ORG);return {status:decision};}};
    throw Error('Unexpected module: '+name);
  },exports);
  const form=new FormData();form.set('organization_id',ORG);
  const request=new Request('https://app.example/api/identity-access/organizations/select',{
    method:'POST',headers:{Origin:'https://app.example'},body:form});
  return {POST:exports.POST,request,calls};
}
test('verified permanent member can select their organization and gets HttpOnly cookie',async()=>{
 const {POST,request,calls}=harness();const result=await POST(request);
 assert.equal(result.status,303);assert.equal(result.headers.get('location'),'/identity-access/organizations?seleccionada=1');
 assert.equal(calls.checks,1);assert.equal(calls.cookies.length,1);
 assert.equal(calls.cookies[0][0],'codezero_organization');
 assert.equal(calls.cookies[0][2].httpOnly,true);
 assert.equal(calls.cookies[0][2].secure,true);
});
test('unverified and anonymous accounts cannot switch organization or write a cookie',async()=>{
  for(const user of [{id:ACTOR,email_confirmed_at:null},{id:ACTOR},{...verified,is_anonymous:true}]){
    const {POST,request,calls}=harness({user});const result=await POST(request);
    assert.equal(result.status,401);
    assert.equal(calls.checks,0);assert.equal(calls.cookies.length,0);
    assert.equal(result.headers.get('cache-control'),'private, no-store');
  }
});
test('null or errored Auth sessions cannot switch organization',async()=>{
  for(const opts of [{dataNull:true},{user:null},{error:{message:'invalid'}}]){
    const {POST,request,calls}=harness(opts);assert.equal((await POST(request)).status,401);
    assert.equal(calls.checks,0);assert.equal(calls.cookies.length,0);
  }
});
test('workspace, CSRF and tenant denial still block selection',async()=>{
  for(const [opts,status] of [[{originAllowed:false},403],[{enabled:false},404],[{decision:403},403]]){
    const {POST,request,calls}=harness(opts);assert.equal((await POST(request)).status,status);
    assert.equal(calls.cookies.length,0);
    if(status!==403||opts.decision!==403)assert.equal(calls.checks,0);
  }
});
