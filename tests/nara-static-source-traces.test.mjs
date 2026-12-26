import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';

const trace=JSON.parse(readFileSync(
 new URL('../docs/nara/NARA_7_STATIC_SOURCE_TRACES.json',import.meta.url),'utf8'));
const bank=JSON.parse(readFileSync(
 new URL('../docs/nara/customer-questions-1000.json',import.meta.url),'utf8'));
const queue=JSON.parse(readFileSync(
 new URL('../docs/nara/NARA_CANDIDATE_EVIDENCE_QUEUE.json',import.meta.url),'utf8'));
const blobs=new Map();

test('seven static source traces correspond to seven unresolved candidate questions',()=>{
 assert.equal(trace.totalCases,7);
 assert.equal(trace.traces.length,7);
 assert.equal(trace.independentlyCertified,0);
 assert.equal(new Set(trace.traces.map(x=>x.id)).size,7);
 for(const row of trace.traces){
  const indexed=bank.cases[row.id-1];
  const candidate=queue.rows.find(q=>q.id===row.id);
  assert.equal(row.question,indexed.question);
  assert.equal(row.sourceGuideUrl,candidate?.sourceUrl);
  assert.equal(row.staticCodeObserved,true);
  assert.equal(row.certified,false);
  assert.equal(row.actualUiFeatureVerified,false);
  assert.equal(row.authenticatedBrowserTestRun,false);
  assert.equal(row.tenantPermissionValidated,false);
  assert.equal(row.liveGuidePublished,false);
  assert.equal(row.independentHumanReviewed,false);
  assert.ok(row.codeEvidence.length>=2);
 }
});

test('each source anchor is backed by an unchanged actual Git blob and line',()=>{
 for(const row of trace.traces){
  for(const evidence of row.codeEvidence){
   assert.ok(/^(?:app|lib)\//.test(evidence.path));
   let source=blobs.get(evidence.path);
   if(!source){
    source=readFileSync(new URL('../'+evidence.path,import.meta.url),'utf8');
    blobs.set(evidence.path,source);
   }
   const sha=createHash('sha1')
    .update('blob '+Buffer.byteLength(source)+'\0'+source)
    .digest('hex');
   assert.equal(sha,evidence.blobSha,
    'source changed since evidence recorded: '+evidence.path);
   const line=source.split('\n')[evidence.matchedLine-1];
   assert.ok(line?.includes(evidence.needle),
    'missing literal UI anchor #'+row.id+': '+evidence.path);
   assert.equal(line.trim().slice(0,350),evidence.sourceExcerpt,
    'source text changed: '+evidence.path+':'+evidence.matchedLine);
  }
 }
});

test('a static code match is not a permission or production certification',()=>{
 assert.equal(trace.liveSiteVerified,false);
 assert.equal(trace.ciNodeSuiteRun,false);
 assert.ok(trace.traces.every(row=>!row.certified&&!row.independentHumanReviewed));
});
