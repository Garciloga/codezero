import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import ts from 'typescript';
import {uniqueTextForm} from '../lib/text-form.ts';
import {prepareSupportReplay} from '../lib/support-action-idempotency.mjs';
const actor='00000000-0000-4000-8000-000000000001';
const names=['CODEZERO_ENVIRONMENT','GARCILOGA_SUPPORT_OPERATOR_DESK','GARCILOGA_SUPPORT_CUSTOMER_STATE','GARCILOGA_SUPPORT_ACTION_IDEMPOTENCY'];
let saved;
test.beforeEach(()=>{saved=Object.fromEntries(names.map(key=>[key,process.env[key]]));Object.assign(process.env,{CODEZERO_ENVIRONMENT:'sandbox',GARCILOGA_SUPPORT_OPERATOR_DESK:'1',GARCILOGA_SUPPORT_CUSTOMER_STATE:'1',GARCILOGA_SUPPORT_ACTION_IDEMPOTENCY:'0'});});
test.afterEach(()=>{for(const key of names){if(saved[key]===undefined)delete process.env[key];else process.env[key]=saved[key];}});

function route(path,{user={id:actor},adminAllowed=true,rpcError=null}={}){
 const calls=[];
 const code=ts.transpileModule(readFileSync(path,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 const dependencies={
  'next/server':{NextResponse:{json:(body,init)=>Response.json(body,init),redirect:(url,status)=>new Response(null,{status,headers:{location:String(url)}})}},
  'supabase-server':{createServerSupabase:async()=>({auth:{getUser:async()=>({data:{user}})}})},
  admin:{requireAdmin:async()=>{if(!adminAllowed)throw Error('FORBIDDEN');},createAdminSupabase:()=>({rpc:async(name,args)=>{calls.push({name,args});return {data:42,error:rpcError};}})},
  security:{isTrustedBrowserRequest:req=>req.headers.get('origin')==='https://qa.invalid'},
  'rate-limit':{consumeRateLimit:async()=>({allowed:true})},
  'bounded-form':{boundedForm:req=>req.formData(),FORM_LIMIT_BYTES:256000},
  'text-form':{uniqueTextForm},'support-action-idempotency.mjs':{prepareSupportReplay}
 };
 const module={exports:{}};
 new Function('require','module','exports',code)(name=>{const dep=dependencies[name]??dependencies[name.split('/').at(-1)];if(!dep)throw Error('UNEXPECTED_IMPORT:'+name);return dep;},module,module.exports);
 return {...module.exports,calls};
}
const operator=options=>route('app/api/admin/support/tickets/action/route.ts',options);
const customer=options=>route('app/api/support/tickets/[id]/state/route.ts',options);
const request=(data,origin='https://qa.invalid')=>new Request('https://qa.invalid/api/support',{method:'POST',headers:{origin},body:data instanceof FormData?data:new URLSearchParams(data)});

test('operator denies disabled feature, foreign origin, missing session and non-admin before RPC',async()=>{
 for(const scenario of ['disabled','origin','session','permission']){
  const r=operator({user:scenario==='session'?null:undefined,adminAllowed:scenario!=='permission'});
  if(scenario==='disabled')process.env.CODEZERO_ENVIRONMENT='production';
  const response=await r.POST(request({ticket_id:'42',action:'close'},scenario==='origin'?'https://foreign.invalid':'https://qa.invalid'));
  assert.equal(response.status,{disabled:404,origin:403,session:303,permission:403}[scenario]);assert.equal(r.calls.length,0);
  process.env.CODEZERO_ENVIRONMENT='sandbox';
 }
});

test('operator rejects duplicate scalars and file values without mutating a ticket',async()=>{
 for(const key of ['ticket_id','action','body','status']){
  const r=operator(),body=new URLSearchParams({ticket_id:'42',action:'reply',body:'Update',status:'waiting_user'});body.append(key,'different');
  assert.equal((await r.POST(request(body))).status,400);assert.equal(r.calls.length,0);
 }
 const r=operator(),form=new FormData();form.set('ticket_id','42');form.set('action','note');form.set('body',new File(['private'],'note.txt'));
 assert.equal((await r.POST(request(form))).status,400);assert.equal(r.calls.length,0);
});

test('operator dispatches permitted actions with the authenticated actor and allowlisted payload',async()=>{
 const scenarios=[['assign',{assignee_id:actor}],['priority',{priority:'high'}],['transition',{status:'in_progress'}],['reply',{body:'A reply',status:'waiting_user'}],['note',{body:'Private note'}],['resolve',{body:'Resolution verified'}],['close',{}],['reopen',{}]];
 for(const [action,fields] of scenarios){
  const r=operator();assert.equal((await r.POST(request({ticket_id:'42',action,...fields,actor:'forged',organization_id:'foreign'}))).status,303);
  assert.deepEqual(r.calls,[{name:'support_operator_action',args:{p_actor:actor,p_ticket:42,p_action:action,p_payload:fields}}]);
 }
});

test('operator maps missing, forbidden and stale tickets without reporting success',async()=>{
 for(const [message,status] of [['TICKET_NOT_FOUND',404],['FORBIDDEN',403],['TICKET_INVALID_TRANSITION',303]]){
  const r=operator({rpcError:{message}}),res=await r.POST(request({ticket_id:'42',action:'close'}));assert.equal(res.status,status);
  if(status===303)assert.match(res.headers.get('location'),/result=invalid/);
 }
});

test('replayed operator message uses the existing idempotency RPC and rejects conflicts',async()=>{
 process.env.GARCILOGA_SUPPORT_ACTION_IDEMPOTENCY='1';
 const r=operator({rpcError:{message:'REQUEST_CONFLICT'}});
 const res=await r.POST(request({ticket_id:'42',action:'reply',body:'Update',status:'waiting_user',request_id:actor}));
 assert.equal(res.status,409);assert.equal(r.calls[0].name,'submit_support_action_once');assert.equal(r.calls[0].args.p_actor,actor);
});

test('customer state rejects ambiguous action and cannot supply another actor',async()=>{
 const r=customer(),bad=new URLSearchParams([['action','close'],['action','reopen']]);
 assert.equal((await r.POST(request(bad),{params:Promise.resolve({id:'42'})})).status,400);assert.equal(r.calls.length,0);
 const res=await r.POST(request({action:'close',actor:'foreign'}),{params:Promise.resolve({id:'42'})});assert.equal(res.status,303);
 assert.deepEqual(r.calls,[{name:'set_support_ticket_customer_state',args:{p_actor:actor,p_ticket:42,p_action:'close'}}]);
});
