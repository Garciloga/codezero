import test from 'node:test';import assert from 'node:assert/strict';import {loadTs} from './helpers/load-typescript.mjs';
const org='00000000-0000-4000-8000-000000000001',target='00000000-0000-4000-8000-000000000002',actor='00000000-0000-4000-8000-000000000003';
function route({enabled=true,session=true,manager=true,rate=true,error=null,throws=false}={}){
 const calls=[];const {POST}=loadTs('app/api/company/lifecycle/route.ts',{
  'next/server':{NextResponse:{redirect:(url,status)=>new Response(null,{status,headers:{location:String(url)}})}},
  '../../../../lib/company-member-lifecycle-feature':{companyMemberLifecycleEnabled:()=>enabled},
  '../../../../lib/workspace-server':{workspaceUser:async()=>session?{user:{id:actor}}:null},
  '../../../../lib/company-server':{companyContext:async()=>({manager})},
  '../../../../lib/admin':{createAdminSupabase:()=>({rpc:async(name,args)=>{calls.push({name,args});if(throws)throw Error('sensitive details');return {error:error?{message:error}:null};}})},
  '../../../../lib/rate-limit':{consumeRateLimit:async()=>({allowed:rate})}
 });return {POST,calls};
}
const data=()=>({organization_id:org,user_id:target,action:'reactivate',reason:'Motivo verificado'});
const request=(fields=data(),origin='https://qa.invalid')=>new Request('https://qa.invalid/api/company/lifecycle',{method:'POST',headers:{origin},body:fields instanceof FormData?fields:new URLSearchParams(fields)});
for(const [name,options,status] of [['flag',{enabled:false},404],['auth',{session:false},401],['role',{manager:false},403],['limit',{rate:false},429]])test('lifecycle fails closed: '+name,async()=>{const r=route(options);assert.equal((await r.POST(request())).status,status);assert.equal(r.calls.length,0);});
test('cross origin cannot invoke administrative RPC',async()=>{const r=route();assert.equal((await r.POST(request(data(),'https://foreign.invalid'))).status,403);assert.equal(r.calls.length,0);});
test('duplicate identity and forged actor fields cannot reach RPC',async()=>{for(const key of ['user_id','organization_id','actor_id']){const f=new FormData();for(const [k,v] of Object.entries(data()))f.append(k,v);f.append(key,actor);const r=route();assert.equal((await r.POST(request(f))).status,400);assert.equal(r.calls.length,0);}});
test('lifecycle uses authenticated actor and exact organization, returns safe location',async()=>{const r=route();const res=await r.POST(request());assert.equal(res.status,303);assert.equal(res.headers.get('location'),`https://qa.invalid/teams/${org}/lifecycle?result=saved`);assert.deepEqual(r.calls,[{name:'change_company_member_state',args:{p_org:org,p_actor:actor,p_target:target,p_action:'reactivate',p_reason:'Motivo verificado',p_manager:null}}]);});
test('database conflict and transport errors expose no internal data',async()=>{for(const error of ['RESERVED_SEAT_RECONCILIATION_REQUIRED','LAST_ACTIVE_OWNER']){const r=route({error});const res=await r.POST(request());assert.equal(res.status,409);assert.deepEqual(await res.json(),{error});}const r=route({throws:true});const res=await r.POST(request());assert.equal(res.status,503);assert.deepEqual(await res.json(),{error:'MEMBER_UPDATE_UNAVAILABLE'});});
