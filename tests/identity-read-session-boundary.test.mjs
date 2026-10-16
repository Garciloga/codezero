import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
const require = createRequire(import.meta.url);
const ts = require('typescript');
const ORG='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const ACTOR='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const VERIFIED={id:ACTOR,email_confirmed_at:'2026-10-16T12:00:00Z',is_anonymous:false};
const base=new URL('../app/api/identity-access/', import.meta.url);
function load(kind,{user=VERIFIED,dataNull=false,error=null,enabled=true,readStatus=200,readFailure=false}={}) {
  const path=new URL(kind+'/route.ts',base);
  const src=readFileSync(path,'utf8');
  const transpiled=ts.transpileModule(src,{reportDiagnostics:true,
    compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}});
  assert.deepEqual(transpiled.diagnostics??[],[]);
  const calls={user:0,read:0,signout:0,settings:0,cookies:[]};
  const client={auth:{getUser:async()=>{calls.user++;return {data:dataNull?null:{user},error}}}};
  const exports={};
  class FakeNextResponse extends Response {
    cookies={delete:(key)=>calls.cookies.push(key)};
  }
  new Function('require','exports',transpiled.outputText)(name=>{
    if(name==='next/server')return {NextResponse:FakeNextResponse};
    if(name.includes('supabase-server'))return {createServerSupabase:async()=>{calls.settings++;return client;}};
    if(name.includes('workspace-sandbox'))return {workspaceEnabled:()=>enabled};
    if(name.includes('permission-policy'))return {validOrganizationId:v=>typeof v==='string'&&/^[0-9a-f-]{36}$/.test(v),
      readOrganizationPermissions:async(c,actor,org)=>{calls.read++;assert.equal(c,client);assert.equal(actor,ACTOR);assert.equal(org,ORG);
        if(readFailure)throw Error('private SQL');return {status:readStatus,body:{organizationId:org,role:'learner',permissions:{canReadOwnMembership:true}}};}};
    if(name.includes('session-security'))return {isSameOriginMutation:()=>true,revokeAllSessions:async()=>{calls.signout++;return 204;}};
    if(name.includes('organization-selection'))return {ORGANIZATION_CONTEXT_COOKIE:'codezero_organization'};
    throw Error('unexpected import: '+name);
  },exports);
  return {...exports,calls};
}
const req=(query='organization_id='+ORG)=>new Request('https://app.example/api/identity-access/permissions'+(query?'?'+query:''));

test('valid confirmed nonanonymous user receives only scoped permissions',async()=>{
  const api=load('permissions');const r=await api.GET(req());
  assert.equal(r.status,200);assert.deepEqual(await r.json(),{
    organizationId:ORG,role:'learner',permissions:{canReadOwnMembership:true}});
  assert.equal(r.headers.get('cache-control'),'private, no-store');
  assert.deepEqual(api.calls,{user:1,read:1,signout:0,settings:1,cookies:[]});
});
test('unverified and anonymous users cannot query permissions despite a session',async()=>{
  for(const u of [{id:ACTOR,email_confirmed_at:null},{id:ACTOR},{...VERIFIED,is_anonymous:true},{...VERIFIED,email_confirmed_at:''}]){
    const api=load('permissions',{user:u});const r=await api.GET(req());
    assert.equal(r.status,401);assert.equal(r.headers.get('cache-control'),'private, no-store');
    assert.equal(api.calls.read,0);
  }
});
test('missing data, missing user, or Auth errors yield 401 without permission reads',async()=>{
  for(const opts of [{dataNull:true},{user:null},{error:{message:'private'}}]){
    const api=load('permissions',opts);const r=await api.GET(req());
    assert.equal(r.status,401);assert.equal(api.calls.read,0);
  }
});
test('missing, duplicate and malformed organization IDs reject before creating client',async()=>{
  for(const q of ['','organization_id='+ORG+'&organization_id='+ORG,'organization_id=../../../secrets',
    'organization_id=','organization_id=not-a-uuid']){
    const api=load('permissions'),r=await api.GET(req(q));
    assert.equal(r.status,400,q);assert.equal(api.calls.settings,0);
  }
});
test('disabled workspaces and failed tenant checks never return permission data',async()=>{
  const disabled=load('permissions',{enabled:false});assert.equal((await disabled.GET(req())).status,404);
  assert.equal(disabled.calls.settings,0);
  for(const status of [403,503]){const api=load('permissions',{readStatus:status});const r=await api.GET(req());
    assert.equal(r.status,status);assert.equal(await r.text(),'');}
});
test('backend exceptions are generic 503 without tenant details',async()=>{
  const api=load('permissions',{readFailure:true});const r=await api.GET(req());
  assert.equal(r.status,503);assert.equal(await r.text(),'');assert.equal(api.calls.read,1);
});
test('session introspection returns authentication boolean without user identifiers',async()=>{
  const api=load('sessions'),r=await api.GET();assert.equal(r.status,200);
  assert.deepEqual(await r.json(),{authenticated:true});
  assert.equal(r.headers.get('cache-control'),'private, no-store');
});
test('session introspection handles null data and expired users as 401, not 503',async()=>{
  for(const opts of [{dataNull:true},{user:null},{error:{message:'expired'}}]){
    const api=load('sessions',opts),r=await api.GET();assert.equal(r.status,401);
    assert.equal(r.headers.get('cache-control'),'private, no-store');
    assert.equal(api.calls.signout,0);
  }
});
test('session GET never invokes global signout or deletes organization cookie',async()=>{
  const api=load('sessions');await api.GET();assert.equal(api.calls.signout,0);assert.deepEqual(api.calls.cookies,[]);
});
