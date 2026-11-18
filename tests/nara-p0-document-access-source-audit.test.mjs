import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';

const load=name=>JSON.parse(readFileSync(new URL('../docs/nara/'+name,import.meta.url),'utf8'));
const report=load('NARA_P0_DOCUMENT_ACCESS_SOURCE_AUDIT.json');
const queue=load('NARA_ABSTENTION_REVIEW_QUEUE.json');

test('all 18 document-security P0 abstentions are reviewed as code only',()=>{
 const base=queue.rows.filter(r=>r.priority==='P0_PRIVACY'&&r.category==='Documentos y archivos');
 assert.equal(report.total,18);
 assert.equal(report.sourceAnchors,119);
 assert.equal(report.independentlyCertified,0);
 assert.equal(report.testStatus,'NOT_RUN');
 assert.equal(report.livePublishedGuidesVerified,0);
 assert.deepEqual(report.byClassification,{DOCUMENTED_PATH:5,LIMITED_OR_DISTINCT_FLOW:9,NOT_CONFIRMED:4});
 assert.deepEqual(report.rows.map(r=>r.id),base.map(r=>r.id));
 assert.deepEqual(report.rows.filter(r=>r.codeClassification==='NOT_CONFIRMED').map(r=>r.id),[248,249,252,253]);
 assert.deepEqual(report.draftFaqIds,[243,245]);
 for(const row of report.rows){
  const item=base.find(r=>r.id===row.id);
  assert.equal(row.question,item.question);
  assert.equal(row.originalLane,item.lane);
  assert.equal(row.certified,false);
  assert.equal(row.decision,null);
  assert.equal(row.publishedGuideVerified,false);
  assert.equal(row.authenticatedFlowVerified,false);
  assert.equal(row.tenantIsolationVerified,false);
  assert.equal(row.independentHumanReviewed,false);
  assert.deepEqual(row.independentReviewers,[]);
  assert.ok(row.codeEvidence.length>=2,'missing source '+row.id);
 }
});

test('all 119 code excerpts still match exact committed Git SHA and line',()=>{
 const cached=new Map();let count=0;
 for(const row of report.rows)for(const e of row.codeEvidence){
  let f=cached.get(e.path);
  if(!f){
   const content=readFileSync(new URL('../'+e.path,import.meta.url),'utf8');
   const sha=createHash('sha1').update('blob '+Buffer.byteLength(content)+'\0'+content).digest('hex');
   f={sha,lines:content.split('\n')};
   cached.set(e.path,f);
  }
  assert.equal(e.blobSha,f.sha,'source SHA changed '+e.path);
  assert.equal(e.exactExcerpt,f.lines[e.line-1]?.trim().slice(0,350),'source excerpt changed #'+row.id);
  count++;
 }
 assert.equal(count,report.sourceAnchors);
});

test('new document FAQs and regression questions cannot be silently dropped',()=>{
 const employee=readFileSync(new URL('../lib/usage-guides/employee.ts',import.meta.url),'utf8');
 const leader=readFileSync(new URL('../lib/usage-guides/leaders.ts',import.meta.url),'utf8');
 const questions=load('usage-guide-questions.json');
 const faq=[
  [243,'mis-documentos',employee],
  [245,'carpetas-y-documentos-del-equipo',leader],
 ];
 for(const [id,slug,body] of faq){
  const row=report.rows.find(x=>x.id===id);
  assert.ok(body.includes("q:'"+row.question+"'"));
  assert.ok(questions.cases.some(x=>x.question===row.question&&x.guide===slug));
 }
 assert.ok(employee.includes('10 MB si sube la propia persona'));
 assert.ok(leader.includes('solo ve su equipo directo'));
});
