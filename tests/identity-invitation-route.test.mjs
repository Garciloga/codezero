import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {isSameOriginMutation} from '../lib/identity-access/session-security.mjs';
import {revokePendingInvitation} from '../lib/identity-access/invitation-admin.mjs';
const require=createRequire(import.meta.url),ts=require('typescript');
const ORG='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const USER='cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const INVITE='dddddddd-dddd-4ddd-8ddd-dddddddddddd';
const path=new URL('../app/api/identity-access/invitations/revoke/route.ts',import.meta.url);
const transpiled=ts.transpileModule(readFileSync(path,'utf8'),{reportDiagnostics:true,
  compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}});
assert.deepEqual(transpiled.diagnostics??[],[]);
function route({verified=true,role='owner',active=true,orgActive=true,authenticated=true,rate=true,enabled=true,
  rpcError=null}={}){
 const calls={rpc:[],limiter:[],auth:0};
 const rows={profiles:[{id:USER,status:'active'}],organizations:[{id:ORG,name:'Empresa Uno',active:orgActive}],
 organization_memberships:[{organization_id:ORG,user_id:USER,role,active}],
 organization_invitations:[{id:INVITE,organization_id:ORG,expires_at:'2027-11-30T00:00:00Z',accepted_at:null,revoked_at:null}]};
 const client={auth:{getUser:async()=>{calls.auth++;return {data:{user:authenticated?{id:USER,email_confirmed_at:verified?'2026-10-16T00:00:00Z':null}:null},error:null}}},
 from(table){const filters=[];const b={select(){return b},eq(k,v){filters.push([k,v]);return b},
 async maybeSingle(){return {data:rows[table].find(row=>filters.every(([k,v])=>row[k]===v))??null,error:null}}};return b}};
 const exports={};
 new Function('require','exports',transpiled.outputText)(name=>{
  if(name==='next/server')return {NextResponse:{redirect(url,status){return new Response(null,{status,headers:{Location:String(url)}})}}};
  if(name.includes('supabase-server'))return {createServerSupabase:async()=>client};
  if(name.includes('/admin'))return {createAdminSupabase:()=>({rpc:async(fn,args)=>{calls.rpc.push({fn,args});return {error:rpcError}}})};
  if(name.includes('workspace-sandbox'))return {workspaceEnabled:()=>enabled};
  if(name.includes('rate-limit'))return {consumeRateLimit:async(...args)=>{calls.limiter.push(args);return {allowed:rate,retry_after_seconds:30}}};
  if(name.includes('bounded-form'))return {boundedForm:async r=>r.formData()};
  if(name.includes('session-security'))return {isSameOriginMutation};
  if(name.includes('invitation-admin'))return {revokePendingInvitation};
  throw Error('unexpected module '+name);
 },exports);
 return {POST:exports.POST,calls};
}
function request(organizationId=ORG,invitationId=INVITE,origin='https://example.test'){
 const form=new FormData();if(organizationId!==null)form.set('organization_id',organizationId);
 if(invitationId!==null)form.set('invitation_id',invitationId);
 return new Request('https://example.test/api/identity-access/invitations/revoke',{
  method:'POST',headers:origin?{origin}:{},body:form});
}
test('owner revokes via server RPC with verified actor, then redirects to fixed internal URL',async()=>{
 const c=route();const r=await c.POST(request());
 assert.equal(r.status,303);
 assert.equal(r.headers.get('location'),`https://example.test/identity-access/organizations/${ORG}/invitations?revocada=1`);
 assert.equal(r.headers.get('cache-control'),'private, no-store');
 assert.deepEqual(c.calls.limiter,[[`identity-invitation-revoke:${USER}`,10,600]]);
 assert.deepEqual(c.calls.rpc,[{fn:'revoke_company_invitation',args:{p_org:ORG,p_actor:USER,p_invite:INVITE}}]);
});
test('cross-site or missing Origin and workspace-disabled requests never authenticate',async()=>{
 for(const origin of [null,'https://attacker.example']){
  const c=route();assert.equal((await c.POST(request(ORG,INVITE,origin))).status,403);
  assert.equal(c.calls.auth,0);
 }
 const disabled=route({enabled:false});assert.equal((await disabled.POST(request())).status,404);
 assert.equal(disabled.calls.auth,0);
});
test('unverified and signed-out users cannot call admin RPC',async()=>{
 for(const opts of [{verified:false},{authenticated:false}]){
  const c=route(opts);assert.equal((await c.POST(request())).status,401);assert.equal(c.calls.rpc.length,0);
 }
});
test('insufficient roles and wrong organization do not reach admin RPC',async()=>{
 for(const role of ['manager','supervisor','learner']){
  const c=route({role});assert.equal((await c.POST(request())).status,403);assert.equal(c.calls.rpc.length,0);
 }
 const other=route();assert.equal((await other.POST(request('ffffffff-ffff-4fff-8fff-ffffffffffff'))).status,403);
 assert.equal(other.calls.rpc.length,0);
});
test('malformed form and excess requests never invoke RPC',async()=>{
 const c=route({rate:false});assert.equal((await c.POST(request())).status,429);assert.equal(c.calls.rpc.length,0);
 for(const [org,id] of [[null,INVITE],[ORG,null],[ORG,'bad']]){
  const d=route();assert.equal((await d.POST(request(org,id))).status,400);assert.equal(d.calls.rpc.length,0);
 }
 const d=route();const form=new FormData();form.append('organization_id',ORG);form.append('invitation_id',INVITE);form.append('invitation_id',INVITE);
 const duplicate=new Request('https://example.test/api/identity-access/invitations/revoke',{method:'POST',headers:{origin:'https://example.test'},body:form});
 assert.equal((await d.POST(duplicate)).status,400);assert.equal(d.calls.rpc.length,0);
});
test('Postgres conflict produces blank 409, never exposes internal error',async()=>{
 const c=route({rpcError:{message:'FORBIDDEN - private'}});const result=await c.POST(request());
 assert.equal(result.status,409);assert.equal(await result.text(),'');
 assert.equal(result.headers.get('cache-control'),'private, no-store');
});
test('invitations page is scoped to verified actor; has native POST controls and no service key',()=>{
 const path='app/identity-access/organizations/[organizationId]/invitations/page.tsx';
 const source=readFileSync(new URL('../'+path,import.meta.url),'utf8');
 const parsed=ts.createSourceFile(path,source,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);
 assert.equal(parsed.parseDiagnostics.length,0);
 assert.match(source,/workspaceEnabled\(\)/);
 assert.match(source,/auth\.getUser\(\)/);
 assert.match(source,/readPendingInvitations\(client,user\.id,organizationId\)/);
 assert.match(source,/method="post" action="\/api\/identity-access\/invitations\/revoke"/);
 assert.doesNotMatch(source,/createAdminSupabase/);
});
