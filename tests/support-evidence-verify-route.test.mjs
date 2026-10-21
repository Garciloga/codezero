import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import * as inspector from '../lib/support-evidence-storage-inspection.mjs';
const require=createRequire(import.meta.url);
const ts=require('typescript');
const owner='00000000-0000-4000-8000-000000000001';
const path=n=>owner+'/00000000-0000-4000-8000-'+String(n).padStart(12,'0')+'.webp';
const row=n=>({owner_id:owner,evidence_id:'00000000-0000-4000-8000-'+String(n).padStart(12,'0'),
 storage_path:path(n),sha256:'a'.repeat(64),created_at:'2026-10-12T10:00:00.000Z'});
const fixtures=Array.from({length:11},(_,i)=>row(i+1));
const root=new URL('../app/api/admin/support/evidence-review/verify/route.ts',import.meta.url);
const defaultFlags={CODEZERO_ENVIRONMENT:'sandbox',GARCILOGA_SUPPORT_OPERATOR_DESK:'1',
 GARCILOGA_SUPPORT_EVIDENCE_JOURNAL:'1',GARCILOGA_SUPPORT_EVIDENCE_VERIFY:'1'};
function stub(options={}){
 const {authenticated=true,staff=true,rate=true,rows=fixtures.slice(0,1),refs=[],referenceCount=refs.length,
    metadata=()=>({data:{size:1000,contentType:'image/webp'},error:null}),total=rows.length}=options;
 const calls={info:[],downloads:0,delete:0,read:[],roleChecks:0,rate:0};
 const admin={
  from(table){calls.read.push(table);
   const chain={select(){return this},order(){return this},in(){return this},limit(){
    return Promise.resolve(table==='support_evidence_upload_journal' ? {data:rows,error:null,count:total}
      : {data:refs.map(evidence_path=>({evidence_path})),error:null,count:referenceCount});
   }};return chain;},
  storage:{from:bucket=>({info:async p=>{calls.info.push({bucket,path:p});return metadata(p)},
      download:async()=>{calls.downloads++;throw Error('unreachable')},
      remove:async()=>{calls.delete++;throw Error('unreachable')}})}
 };
 const stubs={
  '../../../../../../lib/supabase-server':{createServerSupabase:async()=>({auth:{getUser:async()=>({data:{user:authenticated?{id:owner}:null},error:null})}})},
  '../../../../../../lib/admin':{createAdminSupabase:()=>admin,requireAdmin:async()=>{calls.roleChecks++;if(!staff)throw Error('FORBIDDEN')}},
  '../../../../../../lib/rate-limit':{consumeRateLimit:async()=>{calls.rate++;return {allowed:rate,retry_after_seconds:80}}},
  '../../../../../../lib/support-evidence':{SUPPORT_EVIDENCE_BUCKET:'support-ticket-evidence'},
  '../../../../../../lib/support-evidence-journal.mjs':{
    SUPPORT_EVIDENCE_REVIEW_LIMIT:100,
    reviewSupportEvidenceJournal:(entries,referenced)=>{
     const unlinked=entries.filter(e=>!referenced.includes(e.storage_path)).map(e=>e.storage_path);
     return {scanned:entries.length,reviewUnlinked:unlinked.length,pathsForManualReview:unlinked};
    }},
  '../../../../../../lib/support-evidence-storage-inspection.mjs':inspector
 };
 const source=readFileSync(root,'utf8');
 const code=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 const module={exports:{}};
 new Function('require','module','exports',code)(name=>{if(!Object.hasOwn(stubs,name))throw Error('Unexpected dependency '+name);return stubs[name]},module,module.exports);
 return {GET:module.exports.GET,calls};
}
async function withFlags(flags,action){const old=Object.fromEntries(Object.keys(defaultFlags).map(k=>[k,process.env[k]]));
 Object.assign(process.env,defaultFlags,flags);
 try{return await action()}finally{for(const [k,v] of Object.entries(old)){if(v===undefined)delete process.env[k];else process.env[k]=v}}
}

test('all four feature flags must be present before touching backend',async()=>{
 for(const key of Object.keys(defaultFlags)){
  const app=stub();const r=await withFlags({[key]:'0'},()=>app.GET());
  assert.equal(r.status,404);assert.equal(app.calls.read.length,0);
 }
});
test('unauthenticated and non-admin users cannot query private evidence',async()=>{
 for(const opts of [{authenticated:false},{staff:false}]){
  const app=stub(opts);const r=await withFlags({},()=>app.GET());
  assert.equal(r.status,opts.authenticated===false?401:404);assert.equal(app.calls.read.length,0);
 }
});
test('throttling blocks expensive Storage metadata calls',async()=>{
 const app=stub({rate:false});const r=await withFlags({},()=>app.GET());
 assert.equal(r.status,429);assert.equal(r.headers.get('retry-after'),'80');assert.deepEqual(app.calls.info,[]);
});
test('read-only metadata result is aggregate and never includes private paths',async()=>{
 const app=stub();const response=await withFlags({},()=>app.GET());
 assert.equal(response.status,200);const data=await response.json();
 assert.equal(data.inspected,1);assert.equal(data.presentWebp,1);assert.equal(data.deletionEnabled,false);
 assert.deepEqual(app.calls.info,[{bucket:'support-ticket-evidence',path:path(1)}]);
 assert.deepEqual([app.calls.downloads,app.calls.delete],[0,0]);
 assert.doesNotMatch(JSON.stringify(data),new RegExp(owner));
 assert.equal(response.headers.get('cache-control'),'private, no-store');
});
test('incomplete ticket reference fetch aborts without inspecting Storage',async()=>{
 const app=stub({refs:[],referenceCount:7});const r=await withFlags({},()=>app.GET());
 assert.equal(r.status,503);assert.deepEqual(app.calls.info,[]);
});
test('linked records are never sent to Storage verification',async()=>{
 const app=stub({refs:[path(1)]});const r=await withFlags({},()=>app.GET());
 assert.equal(r.status,200);assert.equal((await r.json()).inspected,0);assert.deepEqual(app.calls.info,[]);
});
test('inspection never reads more than ten objects or claims complete sampling',async()=>{
 const app=stub({rows:fixtures});const response=await withFlags({},()=>app.GET());
 assert.equal(response.status,200);const data=await response.json();
 assert.equal(data.inspected,10);assert.equal(data.candidateCount,11);assert.equal(data.partial,true);
 assert.equal(app.calls.info.length,10);
});
test('failed Storage metadata lookup reports unverified, not missing',async()=>{
 const app=stub({metadata:async()=>{throw Error('private backend timeout')}});
 const r=await withFlags({},()=>app.GET());assert.equal(r.status,200);
 const data=await r.json();assert.equal(data.unverified,1);assert.equal(data.deletionEnabled,false);
 assert.doesNotMatch(JSON.stringify(data),/timeout|backend/);
});
