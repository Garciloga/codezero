import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url), ts=require('typescript');
const ORG='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const INVITE='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const USER='cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const paths={organization:'app/api/identity-access/organizations/select/route.ts',
  invitation:'app/api/identity-access/invitations/revoke/route.ts'};
function route(kind,{user={id:USER,email_confirmed_at:'2026-10-16T18:00:00Z'},userError=null,decision=204,enabled=true}={}){
 const source=readFileSync(new URL('../'+paths[kind],import.meta.url),'utf8');
 const output=ts.transpileModule(source,{reportDiagnostics:true,
   compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}});
 assert.deepEqual(output.diagnostics??[],[]);
 const events={cookies:[],reads:0,rate:0,rpc:0,actor:null,verify:0};
 class StubNextResponse extends Response {
   cookies={set:(...args)=>events.cookies.push(args)};
 }
 const client={auth:{getUser:async()=>{events.verify++;return {data:user===null?null:{user},error:userError}}}};
 const exports={};
 new Function('require','exports',output.outputText)(name=>{
  if(name==='next/server')return {NextResponse:StubNextResponse};
  if(name.includes('supabase-server'))return {createServerSupabase:async()=>client};
  if(name.includes('/admin'))return {createAdminSupabase:()=>({rpc:async(fn,args)=>{events.rpc++;return {error:null}}})};
  if(name.includes('workspace-sandbox'))return {workspaceEnabled:()=>enabled};
  if(name.includes('session-security'))return {isSameOriginMutation:r=>r.headers.get('origin')===new URL(r.url).origin};
  if(name.includes('bounded-form'))return {boundedForm:r=>r.formData()};
  if(name.includes('rate-limit'))return {consumeRateLimit:async()=>{events.rate++;return {allowed:true}}};
  if(name.includes('organization-selection'))return {ORGANIZATION_CONTEXT_COOKIE:'codezero_organization',
    authorizeOrganizationSelection:async(_client,actor,id)=>{events.reads++;events.actor=actor;
      assert.equal(id,ORG);return {status:decision}}};
  if(name.includes('invitation-admin'))return {revokePendingInvitation:async(_client,actor,id,inv,invoke)=>{
    events.reads++;events.actor=actor;assert.equal(id,ORG);assert.equal(inv,INVITE);
    if(decision!==204)return {status:decision};
    const response=await invoke({p_org:id,p_actor:actor,p_invite:inv});
    return {status:response.error?409:204};
  }};
  throw Error('Unexpected import: '+name);
 },exports);
 return {POST:exports.POST,events};
}
function request(kind,host='https://untrusted.example'){
 const form=new FormData();form.set('organization_id',ORG);
 if(kind==='invitation')form.set('invitation_id',INVITE);
 return new Request(host+'/api/identity-access/'+(kind==='invitation'?'invitations/revoke':'organizations/select'),{
   method:'POST',headers:{origin:host},body:form});
}
test('organization preference redirects by relative Location with secure cookie',async()=>{
 const {POST,events}=route('organization');const response=await POST(request('organization'));
 assert.equal(response.status,303);
 assert.equal(response.headers.get('location'),'/identity-access/organizations?seleccionada=1');
 assert.equal(response.headers.get('cache-control'),'private, no-store');
 assert.deepEqual(events.cookies,[["codezero_organization",ORG,{httpOnly:true,secure:true,sameSite:'lax',path:'/',maxAge:2592000}]]);
 assert.equal(events.actor,USER);
});
test('invitation revocation redirect cannot echo host after privileged RPC',async()=>{
 const {POST,events}=route('invitation');const response=await POST(request('invitation'));
 assert.equal(response.status,303);
 assert.equal(response.headers.get('location'),'/identity-access/organizations/'+ORG+'/invitations?revocada=1');
 assert.equal(events.reads,1);assert.equal(events.rpc,1);assert.equal(events.actor,USER);
 assert.equal(response.headers.get('location').includes('untrusted.example'),false);
});
test('neither callback can redirect or mutate when Supabase getUser returns null data',async()=>{
 for(const kind of ['organization','invitation']){
  for(const opts of [{user:null},{userError:{message:'unavailable'}}]){
   const {POST,events}=route(kind,opts);const response=await POST(request(kind));
   assert.equal(response.status,401);
   assert.equal(response.headers.has('location'),false);
   assert.equal(events.reads,0);assert.equal(events.rpc,0);assert.equal(events.cookies.length,0);
  }
 }
});
test('tenant authorization failures never redirect or write cookie',async()=>{
 for(const kind of ['organization','invitation']){
  const {POST,events}=route(kind,{decision:403});const response=await POST(request(kind));
  assert.equal(response.status,403);assert.equal(response.headers.has('location'),false);
  assert.equal(events.cookies.length,0);assert.equal(events.rpc,0);
 }
});
test('origin mismatch stops sensitive actions before checking user',async()=>{
 for(const kind of ['organization','invitation']){
  const {POST,events}=route(kind);
  const form=new FormData();form.set('organization_id',ORG);form.set('invitation_id',INVITE);
  const response=await POST(new Request('https://target.example/api/x',{
    method:'POST',headers:{origin:'https://attacker.example'},body:form}));
  assert.equal(response.status,403);assert.equal(events.verify,0);assert.equal(events.rpc,0);
 }
});
test('unverified user cannot revoke invitation, even with active session',async()=>{
 const {POST,events}=route('invitation',{user:{id:USER,email_confirmed_at:null}});
 const response=await POST(request('invitation'));
 assert.equal(response.status,401);assert.equal(events.rate,0);assert.equal(events.rpc,0);
});
