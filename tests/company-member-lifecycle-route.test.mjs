import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {stripTypeScriptTypes} from 'node:module';
import {parseCompanyMemberLifecycle,companyMemberLifecycleError} from '../lib/company-member-lifecycle.ts';
import {boundedForm} from '../lib/bounded-form.ts';
const org='00000000-0000-4000-8000-000000000001',target='00000000-0000-4000-8000-000000000002';
let enabled,origin,session,manager,rate,rpcError,rpcThrow,calls;
const reset=()=>{enabled=true;origin=true;session=true;manager=true;rate=true;rpcError=null;rpcThrow=false;calls=[];};
globalThis.__lifecycleQA={
 NextResponse:{redirect:(url,status)=>new Response(null,{status,headers:{location:String(url)}})},
 workspaceUser:async()=>session?{user:{id:'actor-from-session'}}:null,
 companyContext:async()=>({manager}),createAdminSupabase:()=>({rpc:async(name,args)=>{calls.push({name,args});if(rpcThrow)throw Error('private secret');return {error:rpcError};}}),
 boundedForm,consumeRateLimit:async()=>({allowed:rate}),trustedWorkspaceMutation:()=>origin,workspaceSandboxEnabled:()=>enabled,
 parseCompanyMemberLifecycle,companyMemberLifecycleError,
};
const src=readFileSync(new URL('../app/api/company/lifecycle/route.ts',import.meta.url),'utf8').replace(/^import .*;\r?\n/gm,'');
const route=await import('data:text/javascript;base64,'+Buffer.from(stripTypeScriptTypes('const {'+Object.keys(globalThis.__lifecycleQA).join(',')+'}=globalThis.__lifecycleQA;\n'+src)).toString('base64'));
const req=(extra={},headers={})=>{const f=new URLSearchParams();for(const [k,v] of Object.entries({organization_id:org,user_id:target,action:'offboard',reason:'Approved resignation',...extra}))f.set(k,v);return new Request('https://qa.example.test/api/company/lifecycle',{method:'POST',body:f,headers});};
for(const [name,alter,status] of [['production disabled',()=>enabled=false,404],['cross origin',()=>origin=false,403],['anonymous',()=>session=false,401],['rate limited',()=>rate=false,429],['employee',()=>manager=false,403]])test(`POST rejects ${name} before RPC`,async()=>{reset();alter();assert.equal((await route.POST(req())).status,status);assert.equal(calls.length,0);});
test('actual bounded request rejects oversized reason body',async()=>{reset();assert.equal((await route.POST(req({reason:'x'.repeat(5000)}))).status,413);assert.equal(calls.length,0);});
test('unknown actor parameter cannot override session identity',async()=>{reset();assert.equal((await route.POST(req({p_actor:'owner-injected'}))).status,400);assert.equal(calls.length,0);});
test('authorized request binds actor and tenant to RPC and redirects only locally',async()=>{reset();const r=await route.POST(req());assert.equal(r.status,303);assert.equal(r.headers.get('location'),`https://qa.example.test/teams/${org}/lifecycle?result=saved`);assert.deepEqual(calls,[{name:'change_company_member_state',args:{p_org:org,p_actor:'actor-from-session',p_target:target,p_action:'offboard',p_reason:'Approved resignation',p_manager:null}}]);});
test('database denial remains forbidden',async()=>{reset();rpcError={message:'FORBIDDEN'};const r=await route.POST(req());assert.equal(r.status,403);assert.deepEqual(await r.json(),{error:'FORBIDDEN'});});
test('seat conflict remains conflict',async()=>{reset();rpcError={message:'CONTRACT_SEAT_CAPACITY_EXCEEDED'};const r=await route.POST(req({action:'reactivate'}));assert.equal(r.status,409);});
test('unexpected RPC error never exposes internal data',async()=>{reset();rpcError={message:'SQL password=secret'};const r=await route.POST(req());assert.equal(r.status,503);assert.deepEqual(await r.json(),{error:'MEMBER_UPDATE_UNAVAILABLE'});});
test('transport errors fail closed',async()=>{reset();rpcThrow=true;assert.equal((await route.POST(req())).status,503);});
test('HTML form error returns to accessible feedback without private details',async()=>{reset();rpcError={message:'SQL password=secret'};const r=await route.POST(req({}, {accept:'text/html'}));assert.equal(r.status,303);assert.equal(r.headers.get('location'),`https://qa.example.test/teams/${org}/lifecycle?result=failed`);});
