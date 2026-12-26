import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';

const files = [
 'NARA_7_STATIC_SOURCE_TRACES.json',
 'NARA_TIME_OFF_STATIC_SOURCE_TRACES.json',
 'NARA_PRIVACY_BILLING_ACCESS_SOURCE_TRACES.json',
 'NARA_PRESENCE_OFFLINE_SOURCE_TRACES.json',
 'NARA_OVERTIME_CORRECTION_SOURCE_TRACES.json',
 'NARA_TIMEOFF_ACCOUNT_SOURCE_TRACES.json',
 'NARA_EMPLOYEE_DOCUMENTS_SOURCE_TRACES.json',
 'NARA_NOTICES_EXPORT_SUPPORT_SOURCE_TRACES.json',
 'NARA_651_FORMAL_ASSESSMENT_SOURCE_TRACE.json'
];
const load = name => JSON.parse(readFileSync(new URL('../docs/nara/'+name,import.meta.url),'utf8'));
const sources=files.map(load);
const traces=sources.flatMap(data=>data.traces);
const queue=load('NARA_CANDIDATE_EVIDENCE_QUEUE.json');
const bank=load('customer-questions-1000.json');

test('all 32 candidate questions have unique code traces but zero independent certifications',()=>{
 assert.equal(queue.total,32);
 assert.equal(traces.length,32);
 assert.equal(new Set(traces.map(t=>t.id)).size,32);
 assert.deepEqual(
  traces.map(t=>t.id).sort((a,b)=>a-b),
  queue.rows.map(q=>q.id).sort((a,b)=>a-b)
 );
 for(const group of sources){
  assert.equal(group.totalCases,group.traces.length);
  assert.equal(group.independentlyCertified,0);
  assert.equal(group.liveSiteVerified,false);
  assert.equal(group.ciNodeSuiteRun,false);
 }
 for(const trace of traces){
  const candidate=queue.rows.find(q=>q.id===trace.id);
  assert.equal(trace.question,bank.cases[trace.id-1].question);
  assert.equal(trace.sourceGuideUrl,candidate.sourceUrl);
  assert.ok(trace.codeEvidence.length>=2,'trace '+trace.id+' empty');
  for(const key of [
   'certified','actualUiFeatureVerified','authenticatedBrowserTestRun',
   'tenantPermissionValidated','liveGuidePublished','independentHumanReviewed'
  ])assert.equal(trace[key],false,trace.id+': '+key);
 }
 const formal=traces.find(t=>t.id===651);
 assert.equal(formal.availabilityRequiresFeatureFlag,true);
 assert.equal(formal.doNotConflatePracticeWithTraining,true);
 assert.equal(formal.certified,false);
});

test('all static anchors match current committed Git blob SHAs and line text',()=>{
 const cache=new Map();
 for(const trace of traces)for(const evidence of trace.codeEvidence){
  assert.match(evidence.path,/^(app|lib)\//);
  let source=cache.get(evidence.path);
  if(!source){
   const value=readFileSync(new URL('../'+evidence.path,import.meta.url),'utf8');
   const sha=createHash('sha1').update('blob '+Buffer.byteLength(value)+'\0'+value).digest('hex');
   source={sha,lines:value.split('\n')};
   cache.set(evidence.path,source);
  }
  assert.equal(source.sha,evidence.blobSha,'file SHA differs: '+evidence.path);
  const line=source.lines[evidence.matchedLine-1]?.trim();
  assert.ok(line?.includes(evidence.needle),'missing anchor: '+trace.id+' '+evidence.path);
  assert.equal(line.slice(0,350),evidence.sourceExcerpt,'changed excerpt: '+trace.id);
 }
});
