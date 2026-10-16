import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {applyMembershipChange,MEMBERSHIP_MUTATION_BUCKET} from '../lib/identity-access/membership-update.mjs';
import {isSameOriginMutation} from '../lib/identity-access/session-security.mjs';
const require=createRequire(import.meta.url);const ts=require('typescript');
const file=new URL('../app/api/identity-access/memberships/update/route.ts',import.meta.url);
const src=readFileSync(file,'utf8');
const mod=ts.transpileModule(src,{reportDiagnostics:true,compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}});
assert.deepEqual(mod.diagnostics??[],[]);
const ORG='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const USER='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const ACTOR='cccccccc-cccc-4ccc-8ccc-cccccccccccc';
function build({user=true,role='owner',enabled=true,allowed=true,rpcError=null}={}) {
 const calls={auth:0,rpc:[],rate:[],reads:[]};
 const rows={profiles:[{id:ACTOR,status:'active'}],organizations:[{id:ORG,active:true}],organization_memberships:[
 {organization_id:ORG,user_id:ACTOR,role,active:true},
 {organization_id:ORG,user_id:USER,role:'learner',active:true}]};
 const client={auth:{getUser:async()=>{calls.auth++;return {data:{user:user?{id:ACTOR,email_confirmed_at:'2026-10-16T12:00:00Z',is_anonymous:false}:null},error:null}}},
  from(table){const filters=[];const q={select(){return q},eq(k,v){filters.push([k,v]);return q},
    async maybeSingle(){calls.reads.push({table,filters});return {data:rows[table].find(r=>filters.every(([k,v])=>r[k]===v))??null,error:null}}};return q;}};
 const exports={};
 new Function('require','exports',mod.outputText)(name=>{
  if(name.includes('supabase-server'))return {createServerSupabase:async()=>client};
  if(name.includes('/admin'))return {createAdminSupabase:()=>({rpc:async (fn,args)=>{calls.rpc.push({fn,args});return {error:rpcError}}})};
  if(name.includes('workspace-sandbox'))return {workspaceEnabled:()=>enabled};
  if(name.includes('session-security'))return {isSameOriginMutation};
  if(name.includes('rate-limit'))return {consumeRateLimit:async (...args)=>{calls.rate.push(args);return {allowed,retry_after_seconds:20}}};
  if(name.includes('bounded-form'))return {boundedForm:async req=>req.formData()};
  if(name.includes('membership-update'))return {applyMembershipChange,MEMBERSHIP_MUTATION_BUCKET};
  throw Error('Unknown import '+name);
 },exports);
 return {POST:exports.POST,calls};
}
function request(changes={},origin='https://garciloga.example'){
 const form=new FormData();const fields={organization_id:ORG,target_user_id:USER,role:'supervisor',active:'1',...changes};
 for(const [k,v] of Object.entries(fields))if(v!=null)form.set(k,v);
 return new Request('https://garciloga.example/api/identity-access/memberships/update',{
  method:'POST',headers:origin?{origin}:{},body:form});
}
test('only a verified owner reaches atomic RPC with verified actor ID',async()=>{
 const c=build();const response=await c.POST(request());
 assert.equal(response.status,204);
 assert.equal(response.headers.get('Cache-Control'),'private, no-store');
 assert.deepEqual(c.calls.rpc,[{fn:'update_workspace_member',args:{
  p_org:ORG,p_actor:ACTOR,p_target:USER,p_role:'supervisor',p_reports:null,p_active:true}}]);
 assert.deepEqual(c.calls.rate,[[`identity-membership-change:${ACTOR}`,10,600]]);
});
test('cross-site requests, disabled workspace or missing session cannot reach admin RPC',async()=>{
 for(const options of [{},{},{enabled:false},{user:false}]){
  const c=build(options);const origin=options.enabled===false||options.user===false?'https://garciloga.example':options===null?'':'https://evil.example';
  const r=await c.POST(request({},origin));assert.ok([401,403,404].includes(r.status));assert.equal(c.calls.rpc.length,0);
 }
});
test('rate limit and tenant role denial prevents privileged RPC invocation',async()=>{
 const denied=build({allowed:false});assert.equal((await denied.POST(request())).status,429);
 assert.equal(denied.calls.rpc.length,0);
 const learner=build({role:'learner'});assert.equal((await learner.POST(request())).status,403);
 assert.equal(learner.calls.rpc.length,0);
});
test('invalid, duplicate or missing fields and forbidden owner grant fail closed',async()=>{
 for(const overrides of [{role:'platform-admin'}, {active:'TRUE'}, {target_user_id:'not-uuid'}, {organization_id:null}]){
  const c=build();assert.ok([400,403].includes((await c.POST(request(overrides))).status));assert.equal(c.calls.rpc.length,0);
 }
 const admin=build({role:'admin'});assert.equal((await admin.POST(request({role:'owner'}))).status,403);assert.equal(admin.calls.rpc.length,0);
 const c=build();const form=new FormData();for(const [k,v] of Object.entries({organization_id:ORG,target_user_id:USER,role:'learner',active:'1'})) form.append(k,v);
 form.append('target_user_id',USER);
 const dup=new Request('https://garciloga.example/api/identity-access/memberships/update',{method:'POST',headers:{origin:'https://garciloga.example'},body:form});
 assert.equal((await c.POST(dup)).status,400);assert.equal(c.calls.rpc.length,0);
});
test('RPC rejection is translated to generic 409 without disclosing details',async()=>{
 const c=build({rpcError:{message:'LAST_ACTIVE_OWNER secret'}});
 const res=await c.POST(request());assert.equal(res.status,409);assert.equal(res.headers.get('cache-control'),'private, no-store');
 assert.equal(await res.text(),'');
});
