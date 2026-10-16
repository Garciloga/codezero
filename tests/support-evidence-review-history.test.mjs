import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {SUPPORT_REVIEW_OBSERVATIONS} from '../lib/support-evidence-review-action.mjs';
const require=createRequire(import.meta.url),ts=require('typescript');
const actor='00000000-0000-4000-8000-000000000001';
const flags={CODEZERO_ENVIRONMENT:'sandbox',GARCILOGA_SUPPORT_OPERATOR_DESK:'1',
 GARCILOGA_SUPPORT_EVIDENCE_JOURNAL:'1',GARCILOGA_SUPPORT_EVIDENCE_PAGES:'1',
 GARCILOGA_SUPPORT_EVIDENCE_REVIEWS:'1'};
async function withFlags(next,run){const old=Object.fromEntries(Object.keys(flags).map(k=>[k,process.env[k]]));
 Object.assign(process.env,flags,next);try{return await run()}finally{
 for(const [k,v]of Object.entries(old))if(v===undefined)delete process.env[k];else process.env[k]=v;
 }}
const validEvent={id:3,actor_id:actor,observation:'linked_observed',note:'',ticket_linked_at_review:true,created_at:'2026-10-16T10:00:00Z'};
function harness({user={id:actor},staff=true,rate=true,events=[validEvent],count=events.length,error=null}={}){
 const calls={queries:0,auth:0,staff:0,rate:0};
 const admin={from(name){assert.equal(name,'support_evidence_review_events');calls.queries++;const q={select(columns){assert.equal(columns,'id,actor_id,observation,note,ticket_linked_at_review,created_at');return this},eq(name,n){assert.equal(name,'scan_id');assert.equal(n,42);return this},order(){return this},limit(n){assert.equal(n,50);return Promise.resolve({data:events,error,count})}};return q}};
 const mods={
  '../../../../../../lib/supabase-server':{createServerSupabase:async()=>({auth:{getUser:async()=>{calls.auth++;return {data:{user},error:null}}}})},
  '../../../../../../lib/admin':{createAdminSupabase:()=>admin,requireAdmin:async()=>{calls.staff++;if(!staff)throw Error('FORBIDDEN')}},
  '../../../../../../lib/rate-limit':{consumeRateLimit:async()=>{calls.rate++;return {allowed:rate,retry_after_seconds:42}}}},
  '../../../../../../lib/support-evidence-review-action.mjs':{SUPPORT_REVIEW_OBSERVATIONS}
 };
 const source=readFileSync(new URL('../app/api/admin/support/evidence-review/history/route.ts',import.meta.url),'utf8');
 const code=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 const module={exports:{}};new Function('require','module','exports',code)(name=>{assert.ok(Object.hasOwn(mods,name));return mods[name]},module,module.exports);
 return {calls,GET: (suffix='?scan_id=42')=>withFlags({},()=>module.exports.GET(new Request('https://sandbox.invalid/review/history'+suffix))),raw:module.exports.GET};
}
test('five sandbox gates block history before querying auth',async()=>{
 for(const key of Object.keys(flags)){
  const h=harness();const r=await withFlags({[key]:'0'},()=>h.raw(new Request('https://sandbox.invalid/review/history?scan_id=42')));
  assert.equal(r.status,404);assert.equal(h.calls.auth,0);assert.equal(h.calls.queries,0);
 }
});
test('anonymous and non-staff actors never query audit',async()=>{
 for(const opts of [{user:null},{staff:false}]){
  const h=harness(opts);assert.equal((await h.GET()).status,opts.user===null?401:404);
  assert.equal(h.calls.queries,0);
 }
});
test('throttle protects private audit',async()=>{
 const h=harness({rate:false});const r=await h.GET();assert.equal(r.status,429);
 assert.equal(r.headers.get('retry-after'),'42');assert.equal(h.calls.queries,0);
});
test('rejects missing, duplicate, malformed and oversized scan IDs',async()=>{
 const h=harness();for(const suffix of ['', '?scan_id=-1','?scan_id=42&scan_id=42','?scan_id=1e4','?scan_id=9007199254740992','?scan_id=00']){
  assert.equal((await h.GET(suffix)).status,400);
 }
 assert.equal(h.calls.queries,0);
});
test('valid audit history returns bounded, private, immutable staff context',async()=>{
 const h=harness();const r=await h.GET();assert.equal(r.status,200);
 assert.equal(r.headers.get('cache-control'),'private, no-store');
 assert.deepEqual(await r.json(),{scanId:42,events:[validEvent],partial:false,deletionEnabled:false});
 assert.equal(h.calls.queries,1);
});
test('partial history is marked and provider errors fail closed',async()=>{
 const h=harness({count:51});assert.equal((await(await h.GET()).json()).partial,true);
 for(const opts of [{error:{message:'private SQL'}},{count:null}]){
  const x=harness(opts);assert.equal((await x.GET()).status,503);
 }
});
test('malformed database rows never leak through the audit response',async()=>{
 for(const row of [{...validEvent,actor_id:null},{...validEvent,note:'x'.repeat(801)},
  {...validEvent,observation:'delete'},{...validEvent,id:'3'}]){
  const h=harness({events:[row]});assert.equal((await h.GET()).status,503);
 }
});
