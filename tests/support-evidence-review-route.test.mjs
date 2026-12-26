import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import * as actions from '../lib/support-evidence-review-action.mjs';
const require=createRequire(import.meta.url);
const ts=require('typescript');
const actor='00000000-0000-4000-8000-000000000002';
const key='00000000-0000-4000-8000-000000000003';
const flags={CODEZERO_ENVIRONMENT:'sandbox',GARCILOGA_SUPPORT_OPERATOR_DESK:'1',
  GARCILOGA_SUPPORT_EVIDENCE_JOURNAL:'1',GARCILOGA_SUPPORT_EVIDENCE_PAGES:'1',
  GARCILOGA_SUPPORT_EVIDENCE_REVIEWS:'1'};
async function withFlags(overrides,fn){
 const old=Object.fromEntries(Object.keys(flags).map(k=>[k,process.env[k]]));
 Object.assign(process.env,flags,overrides);
 try{return await fn()}finally{for(const [k,v]of Object.entries(old)){
  if(v===undefined)delete process.env[k];else process.env[k]=v;
 }}
}
function setup({user={id:actor},staff=true,rate=true,brokenForm=false,
  rpc=async()=>({data:90,error:null})}={}){
 const calls={auth:0,staff:0,rate:0,rpc:[]};
 const deps={
  '../../../../../../lib/supabase-server':{createServerSupabase:async()=>({auth:{getUser:async()=>{calls.auth++;return {data:{user},error:null}}}})},
  '../../../../../../lib/admin':{createAdminSupabase:()=>({rpc:async(...args)=>{calls.rpc.push(args);return rpc(...args)}}),
    requireAdmin:async()=>{calls.staff++;if(!staff)throw Error('staff blocked')}},
  '../../../../../../lib/security':{isTrustedBrowserRequest:req=>req.headers.get('origin')==='https://sandbox.invalid'},
  '../../../../../../lib/rate-limit':{consumeRateLimit:async()=>{calls.rate++;return {allowed:rate,retry_after_seconds:90}}},
  '../../../../../../lib/bounded-form':{boundedForm:async req=>{if(brokenForm)throw Error('invalid multipart');return req.formData()},FORM_LIMIT_BYTES:10000},
  '../../../../../../lib/support-evidence-review-action.mjs':actions
 };
 const source=readFileSync(new URL('../app/api/admin/support/evidence-review/actions/route.ts',import.meta.url),'utf8');
 const code=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 const module={exports:{}};
 new Function('require','module','exports',code)(name=>{
  if(!Object.hasOwn(deps,name))throw Error('unexpected import '+name);return deps[name];
 },module,module.exports);
 const send=async(values={},origin='https://sandbox.invalid')=>{
  const body=new FormData();const merged={scan_id:'21',request_id:key,observation:'linked_observed',note:'',...values};
  for(const [k,v] of Object.entries(merged)) if(v!==null)body.set(k,v);
  return withFlags({},()=>module.exports.POST(new Request('https://sandbox.invalid/api/admin/support/evidence-review/actions',{
   method:'POST',headers:{origin},body
  })));
 };
 return {POST:module.exports.POST,send,calls};
}
test('all five opt-in switches block every write before session access',async()=>{
 for(const key of Object.keys(flags)){
  const app=setup();const r=await withFlags({[key]:'0'},()=>app.POST(new Request('https://sandbox.invalid/')));
  assert.equal(r.status,404);assert.equal(app.calls.auth,0);assert.equal(app.calls.rpc.length,0);
 }
});
test('CSRF origin validation runs before authentication',async()=>{
 const app=setup();const r=await app.send({},'https://evil.invalid');
 assert.equal(r.status,403);assert.equal(app.calls.auth,0);assert.equal(app.calls.rpc.length,0);
});
test('missing user or missing staff permission cannot reach RPC',async()=>{
 for(const options of [{user:null},{staff:false}]){
  const app=setup(options);const r=await app.send();
  assert.equal(r.status,options.user===null?401:404);assert.equal(app.calls.rpc.length,0);
 }
});
test('throttle and invalid multipart refuse write',async()=>{
 for(const options of [{rate:false},{brokenForm:true}]){
  const app=setup(options);const r=await app.send();
  assert.equal(r.status,options.rate===false?429:413);assert.equal(app.calls.rpc.length,0);
 }
});
test('malformed scan number, missing UUID and destructive observations never reach RPC',async()=>{
 const app=setup();for(const form of [{scan_id:'-1'},{request_id:''},{observation:'delete'},{note:'\u0001'}]){
  const r=await app.send(form);assert.equal(r.status,400);
 }
 assert.equal(app.calls.rpc.length,0);
});
test('success uses the authenticated actor and returns only a non-deleting event ID',async()=>{
 const app=setup();const r=await app.send({scan_id:'22',note:'checked'});
 assert.equal(r.status,200);assert.equal(r.headers.get('cache-control'),'private, no-store');
 assert.deepEqual(await r.json(),{recorded:true,reviewEventId:90,deletionEnabled:false});
 assert.deepEqual(app.calls.rpc,[['record_support_evidence_review',{
  p_actor:actor,p_scan_id:22,p_request_id:key,p_observation:'linked_observed',p_note:'checked'
 }]]);
});
test('stale observations, duplicate collisions, and nonexistent journal IDs fail safely',async()=>{
 for(const [message,status] of [['REVIEW_REFERENCE_CHANGED',409],['REVIEW_REQUEST_CONFLICT',409],
  ['REVIEW_EVIDENCE_NOT_FOUND',404],['FORBIDDEN',403]]){
  const app=setup({rpc:async()=>({data:null,error:{message}})});
  const r=await app.send();assert.equal(r.status,status);
  assert.doesNotMatch(await r.text(),new RegExp(actor));
 }
});
test('backend failures or invalid returned event IDs do not disclose provider messages',async()=>{
 for(const rpc of [async()=>{throw Error('private database trace')},async()=>({error:{message:'private SQL trace'},data:null}),
  async()=>({data:0,error:null})]){
  const app=setup({rpc});const r=await app.send();assert.equal(r.status,503);
  assert.doesNotMatch(await r.text(),/private database|private SQL/);
 }
});
