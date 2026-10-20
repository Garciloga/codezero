import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {stripTypeScriptTypes} from 'node:module';
import {unambiguousCompanyManagementForm} from '../lib/company-manage-input.ts';
import {boundedForm} from '../lib/bounded-form.ts';
const org='00000000-0000-4000-8000-000000000001',target='00000000-0000-4000-8000-000000000002';
let sandbox,current,error,role,calls,filters;
const reset=()=>{sandbox=true;current={active:true};error=null;role='admin';calls=[];filters=[];};
const client={from:table=>{const q={table,filters:[]};filters.push(q);const chain={select:()=>chain,eq:(k,v)=>{q.filters.push([k,v]);return chain;},single:async()=>({data:{role},error:null}),maybeSingle:async()=>({data:current,error})};return chain;}};
globalThis.__legacyGuardQA={deliverCompanyInvitation:async()=>null,NextResponse:{redirect:(u,status)=>new Response(null,{status})},
 createAdminSupabase:()=>({...client,rpc:async(name,args)=>{calls.push({name,args});return {error:null};}}),workspaceUser:async()=>({user:{id:'verified-actor'},supabase:client}),
 isUuid:v=>typeof v==='string'&&/^[0-9a-f-]{36}$/.test(v),isTestInvitationEmail:()=>true,validInvitationEmail:()=>true,workspaceProductionEnabled:()=>!sandbox,
 trustedWorkspaceMutation:()=>true,workspaceEnabled:()=>true,workspaceSandboxEnabled:()=>sandbox,parseAssignedActivity:()=>null,boundedForm,unambiguousCompanyManagementForm,consumeRateLimit:async()=>({allowed:true})};
const src=readFileSync(new URL('../app/api/teams/manage/route.ts',import.meta.url),'utf8').replace(/^import .*;\r?\n/gm,'');
const route=await import('data:text/javascript;base64,'+Buffer.from(stripTypeScriptTypes('const {'+Object.keys(globalThis.__legacyGuardQA).join(',')+'}=globalThis.__legacyGuardQA;\n'+src)).toString('base64'));
const request=(active='1')=>new Request('https://qa.example.test/api/teams/manage',{method:'POST',body:new URLSearchParams({action:'member',organization_id:org,user_id:target,role:'learner',reports_to:'',job_title:'Engineer',active})});
test('QA legacy deactivation requires audited lifecycle',async()=>{reset();const r=await route.POST(request('0'));assert.equal(r.status,409);assert.deepEqual(await r.json(),{error:'MEMBER_LIFECYCLE_REQUIRED'});assert.equal(calls.length,0);});
test('QA legacy reactivation requires audited lifecycle',async()=>{reset();current={active:false};assert.equal((await route.POST(request('1'))).status,409);assert.equal(calls.length,0);});
test('QA active role changes preserve state and actor identity',async()=>{reset();assert.equal((await route.POST(request('1'))).status,303);assert.equal(calls[0].args.p_active,true);assert.equal(calls[0].args.p_actor,'verified-actor');});
test('QA inactive role edits do not implicitly reactivate',async()=>{reset();current={active:false};assert.equal((await route.POST(request('0'))).status,303);assert.equal(calls[0].args.p_active,false);});
test('state query scopes both organization and target',async()=>{reset();await route.POST(request());const targetRead=filters.find(q=>q.filters.some(([k])=>k==='user_id'&&q.filters.some(([,v])=>v===target)));assert.ok(targetRead.filters.some(([k,v])=>k==='organization_id'&&v===org));});
test('failed or malformed state never reaches privileged mutation',async()=>{for(const value of [{active:null},{active:'true'}]){reset();current=value;assert.equal((await route.POST(request())).status,503);assert.equal(calls.length,0);}reset();error={message:'private SQL detail'};const r=await route.POST(request());assert.equal(r.status,503);assert.doesNotMatch(await r.text(),/private SQL/);});
test('foreign target is unavailable rather than mutated',async()=>{reset();current=null;assert.equal((await route.POST(request())).status,404);assert.equal(calls.length,0);});
test('learner cannot query target state or mutate it',async()=>{reset();role='learner';assert.equal((await route.POST(request())).status,403);assert.equal(calls.length,0);assert.equal(filters.length,1);});
test('production behavior remains outside the QA-only guard',async()=>{reset();sandbox=false;assert.equal((await route.POST(request('0'))).status,303);assert.equal(calls[0].args.p_active,false);assert.equal(filters.length,1);});
