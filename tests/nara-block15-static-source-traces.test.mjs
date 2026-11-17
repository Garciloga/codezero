import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';

const names=[
 'NARA_PRESENCE_OFFLINE_SOURCE_TRACES.json',
 'NARA_OVERTIME_CORRECTION_SOURCE_TRACES.json',
 'NARA_TIMEOFF_ACCOUNT_SOURCE_TRACES.json',
 'NARA_EMPLOYEE_DOCUMENTS_SOURCE_TRACES.json',
 'NARA_NOTICES_EXPORT_SUPPORT_SOURCE_TRACES.json',
];
const traceFiles=names.map(name=>JSON.parse(readFileSync(
 new URL('../docs/nara/'+name,import.meta.url),'utf8')));
const bank=JSON.parse(readFileSync(new URL('../docs/nara/customer-questions-1000.json',import.meta.url),'utf8'));
const queue=JSON.parse(readFileSync(new URL('../docs/nara/NARA_CANDIDATE_EVIDENCE_QUEUE.json',import.meta.url),'utf8'));
const unresolved=JSON.parse(readFileSync(new URL('../docs/nara/NARA_651_PRACTICE_ASSESSMENT_REVIEW.json',import.meta.url),'utf8'));

test('block 15 contains 17 unique code-only candidates and leaves practice-assessment ambiguous',()=>{
 const rows=traceFiles.flatMap(f=>f.traces);
 assert.equal(rows.length,17);
 assert.equal(new Set(rows.map(r=>r.id)).size,17);
 assert.equal(traceFiles.reduce((n,f)=>n+f.totalCases,0),17);
 assert.equal(unresolved.questionId,651);
 assert.equal(unresolved.certified,false);
 assert.equal(unresolved.staticTraceApproved,false);
 // Block 16 traced #651 to role-training; it stays conditional and uncertified.
 assert.equal(unresolved.reviewState,'STATIC_CODE_TRACED_CONDITIONAL_FEATURE_PENDING_SEMANTIC_QA');
 assert.ok(!rows.some(r=>r.id===651));
 for(const file of traceFiles){
  assert.equal(file.independentlyCertified,0);
  assert.equal(file.ciNodeSuiteRun,false);
  assert.equal(file.liveSiteVerified,false);
 }
 for(const item of rows){
  const inQueue=queue.rows.find(r=>r.id===item.id);
  assert.ok(inQueue,'missing candidate #'+item.id);
  assert.equal(item.question,bank.cases[item.id-1].question);
  assert.equal(item.sourceGuideUrl,inQueue.sourceUrl);
  assert.equal(item.certified,false);
  assert.equal(item.staticSourceOnly,true);
  for(const field of ['actualUiFeatureVerified','authenticatedBrowserTestRun','tenantPermissionValidated','liveGuidePublished','independentHumanReviewed']){
   assert.equal(item[field],false,'not reviewed #'+item.id);
  }
  assert.ok(item.codeEvidence.length>=3);
 }
});

test('block 15 code references match the full checkout Git blobs and exact source lines',()=>{
 const sourceMap=new Map();
 for(const row of traceFiles.flatMap(f=>f.traces))for(const item of row.codeEvidence){
  assert.match(item.path,/^(?:app|lib)\//);
  let cached=sourceMap.get(item.path);
  if(!cached){
   const source=readFileSync(new URL('../'+item.path,import.meta.url),'utf8');
   const sha=createHash('sha1')
    .update('blob '+Buffer.byteLength(source)+'\0'+source).digest('hex');
   cached={sha,lines:source.split('\n')};
   sourceMap.set(item.path,cached);
  }
  assert.equal(cached.sha,item.blobSha,'file changed '+item.path);
  const line=cached.lines[item.matchedLine-1]?.trim();
  assert.ok(line?.includes(item.needle),'anchor missing #'+row.id+':'+item.path);
  assert.equal(line.slice(0,350),item.sourceExcerpt,'excerpt changed #'+row.id);
 }
});
