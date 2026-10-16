import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
const require = createRequire(import.meta.url);
const ts = require('typescript');
const route = readFileSync(new URL('../app/api/identity-access/memberships/update/route.ts', import.meta.url), 'utf8');
const transpiled = ts.transpileModule(route, {reportDiagnostics:true, compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}});
assert.deepEqual(transpiled.diagnostics ?? [], []);
const ACTOR='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const ORG='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const TARGET='cccccccc-cccc-4ccc-8ccc-cccccccccccc';
function setup({user={id:ACTOR,email_confirmed_at:'2026-10-16T12:00:00Z',is_anonymous:false},authError=null,enabled=true,origin=true,gate={allowed:true},rpcError=null}={}) {
 const calls={auth:0,rate:0,read:0,rpc:0,seenArgs:undefined};
 const client={auth:{getUser:async()=>{calls.auth++;return {data:{user},error:authError}}}};
 const exports={};
 new Function('require','exports',transpiled.outputText)(name=>{
  if(name.includes('supabase-server'))return {createServerSupabase:async()=>client};
  if(name.includes('/admin'))return {createAdminSupabase:()=>({rpc:async()=>{calls.rpc++;return {error:rpcError}}})};
  if(name.includes('workspace-sandbox'))return {workspaceEnabled:()=>enabled};
  if(name.includes('session-security'))return {isSameOriginMutation:()=>origin};
  if(name.includes('rate-limit'))return {consumeRateLimit:async()=>{calls.rate++;return gate}};
  if(name.includes('bounded-form'))return {boundedForm:async request=>request.formData()};
  if(name.includes('membership-update'))return {MEMBERSHIP_MUTATION_BUCKET:'identity-membership-change',applyMembershipChange:async(_client,actor,raw,invoke)=>{
    calls.read++;
    calls.seenArgs={actor,raw};
    const r=await invoke({p_actor:actor,p_org:raw.organizationId,p_target:raw.targetUserId,p_role:raw.role,p_active:raw.active,p_reports:raw.reportsTo});
    return {status:r.error ? 409:204};
  }};
  throw Error('Unexpected import '+name);
 },exports);
 const form=new FormData();form.set('organization_id',ORG);form.set('target_user_id',TARGET);form.set('role','manager');form.set('active','1');
 const request=new Request('https://app.example/api/identity-access/memberships/update',{method:'POST',headers:{Origin:'https://app.example'},body:form});
 return {POST:exports.POST,request,calls};
}
test('confirmed permanent owner passes credential gate and RPC receives server-provided actor',async()=>{
 const c=setup();const result=await c.POST(c.request);
 assert.equal(result.status,204);assert.deepEqual(c.calls,{auth:1,rate:1,read:1,rpc:1,
  seenArgs:{actor:ACTOR,raw:{organizationId:ORG,targetUserId:TARGET,role:'manager',active:true,reportsTo:null}}});
});
test('missing email verification cannot touch limiter or privileged RPC',async()=>{
 for(const user of [{id:ACTOR,email_confirmed_at:null},{id:ACTOR},{id:ACTOR,email_confirmed_at:''}]){
  const c=setup({user});const response=await c.POST(c.request);
  assert.equal(response.status,401);assert.equal(response.headers.get('Cache-Control'),'private, no-store');
  assert.equal(c.calls.rate,0);assert.equal(c.calls.read,0);assert.equal(c.calls.rpc,0);
 }
});
test('anonymous users cannot change organization roles even with confirmed field',async()=>{
 const c=setup({user:{id:ACTOR,email_confirmed_at:'2026-10-16T12:00:00Z',is_anonymous:true}});
 assert.equal((await c.POST(c.request)).status,401);
 assert.equal(c.calls.rate,0);assert.equal(c.calls.rpc,0);
});
test('null, malformed and errored getUser responses fail closed without privileges',async()=>{
 for(const opts of [{user:null},{authError:{message:'private'}},{user:{id:ACTOR,email_confirmed_at:null}}]){
  const c=setup(opts);assert.equal((await c.POST(c.request)).status,401);
  assert.equal(c.calls.rpc,0);
 }
});
test('same-origin, workspace and rate gates still prevent unauthorized RPC',async()=>{
 for(const [opts,status] of [[{origin:false},403],[{enabled:false},404],[{gate:{allowed:false,retry_after_seconds:20}},429]]){
  const c=setup(opts);const response=await c.POST(c.request);
  assert.equal(response.status,status);assert.equal(c.calls.rpc,0);
 }
});
test('database rejection returns sanitized conflict without exposing RPC errors',async()=>{
 const c=setup({rpcError:{message:'PRIVATE_ORGANIZATION_NAME'}});
 const response=await c.POST(c.request);
 assert.equal(response.status,409);assert.equal(await response.text(),'');
});
