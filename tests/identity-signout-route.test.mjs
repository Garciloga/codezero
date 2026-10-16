import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {isSameOriginMutation, revokeAllSessions} from '../lib/identity-access/session-security.mjs';
import {ORGANIZATION_CONTEXT_COOKIE} from '../lib/identity-access/organization-selection.mjs';
const require=createRequire(import.meta.url), ts=require('typescript');
const routePath=new URL('../app/api/identity-access/sessions/route.ts',import.meta.url);
const transpiled=ts.transpileModule(readFileSync(routePath,'utf8'),{reportDiagnostics:true,compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}});
assert.deepEqual(transpiled.diagnostics??[],[]);
function route({user=true,authFailure=false,signOutFailure=false}={}) {
 const audit={deleted:[],scopes:[],authenticated:0};
 class FakeNextResponse extends Response {
  cookies={delete(name){audit.deleted.push(name)}};
 }
 const supabase={auth:{getUser:async()=>{audit.authenticated++;return {data:{user:user?{id:'a'}:null},error:authFailure?{message:'private'}:null}},
  signOut:async({scope})=>{audit.scopes.push(scope);return {error:signOutFailure?{message:'private'}:null}}}};
 const exports={};
 new Function('require','exports',transpiled.outputText)(name=>{
  if(name==='next/server')return {NextResponse:FakeNextResponse};
  if(name.includes('supabase-server'))return {createServerSupabase:async()=>supabase};
  if(name.includes('session-security'))return {isSameOriginMutation,revokeAllSessions};
  if(name.includes('organization-selection'))return {ORGANIZATION_CONTEXT_COOKIE};
  throw Error('unknown import '+name);
 },exports);
 return {...exports,audit};
}
const request=(origin='https://garciloga.example')=>new Request('https://garciloga.example/api/identity-access/sessions',{method:'POST',headers:origin?{Origin:origin}:{}});
test('global signout clears only organization context after successful Supabase revocation',async()=>{
 const {POST,audit}=route();const res=await POST(request());
 assert.equal(res.status,204);assert.equal(res.headers.get('cache-control'),'private, no-store');
 assert.deepEqual(audit.scopes,['global']);
 assert.deepEqual(audit.deleted,[ORGANIZATION_CONTEXT_COOKIE]);
});
test('invalid or unauthenticated requests never clear organization selection',async()=>{
 for(const options of [{user:false},{authFailure:true},{signOutFailure:true}]){
  const {POST,audit}=route(options);
  assert.notEqual((await POST(request())).status,204);assert.deepEqual(audit.deleted,[]);
 }
 for(const origin of [null,'https://attacker.example']) {
  const {POST,audit}=route();assert.equal((await POST(request(origin))).status,403);
  assert.equal(audit.authenticated,0);assert.deepEqual(audit.deleted,[]);
 }
});
test('read-only session endpoint does not disclose identity or set context cookies',async()=>{
 const {GET,audit}=route();const res=await GET();
 assert.equal(res.status,200);assert.deepEqual(await res.json(),{authenticated:true});
 assert.deepEqual(audit.deleted,[]);
});
