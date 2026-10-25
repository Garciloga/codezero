import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import ts from 'typescript';
import {POSITION_PROGRAMS} from '../lib/position-curriculum.ts';
import * as domain from '../lib/android-engagement.ts';
const account='00000000-0000-4000-8000-000000000001';
const profile={status:'active',plan_name:'pro'};
let active=true,received=[],submissions=[];
const program=POSITION_PROGRAMS.customer_success;
const state=()=>active?{session:{user:{id:account},profile},position:program.key,submissions,completed:new Set(),progress:{[program.key]:{passed:new Set(),projects:new Set()}}}:null;
const reply=(data,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'private, no-store'}});
globalThis.__androidHttp={...domain,positionState:async()=>state(),positionProgram:key=>key===program.key?program:null,
 mobileToolboxPaused:()=>false,workspaceUser:async()=>active?{user:{id:account},supabase:{rpc:async()=>({data:{revision:0,settings:{},days:{},microAnswers:[],checkpoints:[]},error:null})}}:null,
 engagementBundle:async()=>({accountId:account,scopes:[{organizationId:null,name:'Personal'}],lessons:domain.downloadableLessons(program,{passed:new Set(),projects:new Set(),completed:new Set(),attempted:new Set(),pendingReview:new Set(),entitled:true},'es',{}),position:program.key}),
 positionDownload:async()=>({state:state(),program,lessons:domain.downloadableLessons(program,{passed:new Set(),projects:new Set(),completed:new Set(),attempted:new Set(),pendingReview:new Set(),entitled:true},'es',Object.fromEntries(submissions.map(s=>[s.key,s.id])))}),
 hasCustomerSuccessCourse:p=>p.plan_name==='pro',createAdminSupabase:()=>({rpc:async(name,args)=>{received.push({name,args});return {data:'saved',error:null}}}),reply,
 mobileJson:async req=>{
  if(req.headers.get('origin')!=='https://garciloga.test')return {error:reply({error:'INVALID_ORIGIN'},403)};
  if(!active)return {error:reply({error:'UNAUTHENTICATED'},401)};
  return {body:await req.json(),session:{user:{id:account}}};
 }};
// Run the real route handlers against an isolated session/RPC adapter, never a remote database.
const source=readFileSync(new URL('../app/api/mobile/engagement/route.ts',import.meta.url),'utf8').replace(/^import .*;\n/gm,'');
const names=Object.keys(globalThis.__androidHttp).join(',');
const js=ts.transpile('const {'+names+'}=globalThis.__androidHttp;\n'+source,{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ES2022});
const route=await import('data:text/javascript;base64,'+Buffer.from(js).toString('base64'));
const post=body=>route.POST(new Request('https://garciloga.test/api/mobile/engagement',{method:'POST',headers:{origin:'https://garciloga.test','Content-Type':'application/json'},body:JSON.stringify(body)}));
test('HTTP download → offline payload → reconnect uses the existing submission RPC with the session actor',async()=>{
 const response=await route.GET(new Request('https://garciloga.test/api/mobile/engagement'));
 assert.equal(response.status,200);assert.equal(response.headers.get('cache-control'),'private, no-store');
 const bundle=await response.json();const l=bundle.lessons[0];
 const payload={accountId:account,position:bundle.position,requestId:'00000000-0000-4000-8000-000000000002',item:l.key,contentRevision:l.contentRevision,baseRevision:l.baseRevision,answers:l.questions.map(()=>0),draft:'Evidence and acceptance criteria. '.repeat(8)};
 const sent=await post(payload);assert.equal(sent.status,200);assert.equal((await sent.json()).requestId,payload.requestId);
 assert.equal(received[0].name,'submit_position_practice');assert.equal(received[0].args.p_actor,account);assert.equal(received[0].args.p_org,null);
 // A second device saved newer work: no additional RPC call and the client can retain its payload.
 submissions=[{id:'newer',key:l.key,answers:[],draft:'newer',assistance:'guided'}];
 assert.equal((await post(payload)).status,409);assert.equal(received.length,1);
 assert.equal((await post({...payload,accountId:'00000000-0000-4000-8000-000000000099'})).status,403);
 active=false;assert.equal((await post(payload)).status,401);assert.equal(received.length,1);
 assert.equal((await route.GET(new Request('https://garciloga.test/api/mobile/engagement'))).status,401);
 delete globalThis.__androidHttp;
});
