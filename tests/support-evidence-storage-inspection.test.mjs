import test from 'node:test';
import assert from 'node:assert/strict';
import {inspectSupportEvidenceStorage,MAX_SUPPORT_STORAGE_INSPECTIONS} from '../lib/support-evidence-storage-inspection.mjs';
const owner='00000000-0000-4000-8000-000000000001';
const path=id=>owner+'/00000000-0000-4000-8000-'+String(id).padStart(12,'0')+'.webp';
const metadata={data:{size:1024,contentType:'image/webp'},error:null};

test('inspects exact private WebP metadata without downloading files',async()=>{
 const calls=[];
 const output=await inspectSupportEvidenceStorage([path(1),path(2)],async p=>{calls.push(p);return metadata});
 assert.deepEqual(calls,[path(1),path(2)]);
 assert.deepEqual(output,{inspected:2,presentWebp:2,presentNonconforming:0,unverified:0,deletionEnabled:false});
 assert.ok(Object.isFrozen(output));
 assert.ok(!JSON.stringify(output).includes(owner));
});
test('unknown provider errors and missing metadata never imply object absence',async()=>{
 const results=[{data:null,error:{statusCode:'404',message:'Not found'}},null];
 const result=await inspectSupportEvidenceStorage([path(1),path(2)],async()=>results.shift());
 assert.equal(result.unverified,2);assert.equal(result.presentWebp,0);
});
test('failed requests are counted and do not leak private error messages',async()=>{
 const r=await inspectSupportEvidenceStorage([path(1)],async()=>{throw Error('private bucket credentials')});
 assert.equal(r.unverified,1);assert.doesNotMatch(JSON.stringify(r),/credentials|private bucket/);
});
test('unexpected content type or oversized object is not declared healthy',async()=>{
 const values=[{data:{size:1024,contentType:'text/html'},error:null},
 {data:{size:2097153,contentType:'image/webp'},error:null}];
 const r=await inspectSupportEvidenceStorage([path(1),path(2)],async()=>values.shift());
 assert.equal(r.presentNonconforming,2);
});
test('zero-byte, absent, string or fractional sizes are not declared healthy',async()=>{
 for(const size of [0,null,'1024',42.5]){
  const r=await inspectSupportEvidenceStorage([path(1)],async()=>({data:{size,contentType:'image/webp'},error:null}));
  assert.equal(r.presentNonconforming,1);
 }
});
test('rejects duplicate or invalid paths before calling provider',async()=>{
 let calls=0;const fetch=async()=>{calls++;return metadata};
 for(const paths of [[path(1),path(1)],['../../secrets'],[owner+'/../file.webp'],[null],['X'.repeat(110)]]){
   await assert.rejects(()=>inspectSupportEvidenceStorage(paths,fetch),/INVALID_STORAGE_PATH/);
 }
 assert.equal(calls,0);
});
test('enforces strict per-request inspection cap',async()=>{
 assert.equal(MAX_SUPPORT_STORAGE_INSPECTIONS,10);
 const r=await inspectSupportEvidenceStorage(Array.from({length:10},(_,i)=>path(i+1)),async()=>metadata);
 assert.equal(r.inspected,10);
 await assert.rejects(()=>inspectSupportEvidenceStorage(Array.from({length:11},(_,i)=>path(i+1)),async()=>metadata),/INVALID_STORAGE_INSPECTION/);
});
test('rejects malformed input and never calls provider on validation failure',async()=>{
 for(const values of [undefined,null,{},'path']){
  await assert.rejects(()=>inspectSupportEvidenceStorage(values,async()=>metadata),/INVALID_STORAGE_INSPECTION/);
 }
 await assert.rejects(()=>inspectSupportEvidenceStorage([path(1)],null),/INVALID_STORAGE_INSPECTION/);
});
test('empty input has no side effects',async()=>{
 const r=await inspectSupportEvidenceStorage([],async()=>{throw Error('unreachable')});
 assert.deepEqual(r,{inspected:0,presentWebp:0,presentNonconforming:0,unverified:0,deletionEnabled:false});
});
