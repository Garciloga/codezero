import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';

const load=name=>JSON.parse(readFileSync(new URL('../docs/nara/'+name,import.meta.url),'utf8'));
const report=load('NARA_P0_SECURITY_REMAINING13_SOURCE_AUDIT.json');
const queue=load('NARA_ABSTENTION_REVIEW_QUEUE.json');
const previous=new Set([902,903,905,906,916,918]);

test('remaining 13 safety/privacy P0 questions are individually triaged without certification',()=>{
 const all=queue.rows.filter(x=>x.priority==='P0_PRIVACY'&&x.category==='Seguridad, privacidad y control de datos');
 assert.equal(all.length,19);
 assert.deepEqual(report.rows.map(x=>x.id),all.filter(x=>!previous.has(x.id)).map(x=>x.id));
 assert.equal(report.total,13);
 assert.equal(report.sourceAnchors,139);
 assert.equal(report.independentlyCertified,0);
 assert.equal(report.publicGuideVerified,0);
 assert.equal(report.nodeSuiteStatus,'NOT_RUN');
 assert.deepEqual(report.byClassification,{
  LIMITED_OR_DISTINCT_FLOW:7,NOT_CONFIRMED:3,DOCUMENTED_PATH:3
 });
 assert.deepEqual(report.rows.filter(x=>x.codeClassification==='NOT_CONFIRMED').map(x=>x.id),[904,913,914]);
 for(const row of report.rows){
  assert.ok(row.sourceEvidence.length>=2);
  assert.equal(row.certified,false);
  assert.equal(row.decision,null);
  assert.equal(row.guidePublishedVerified,false);
  assert.equal(row.authenticatedFlowVerified,false);
  assert.equal(row.tenantIsolationVerified,false);
  assert.equal(row.independentHumanReviewed,false);
  assert.deepEqual(row.independentReviewers,[]);
 }
});

test('each of 139 source lines matches exact SHA1 Git blob and line content',()=>{
 const cache=new Map();let verified=0;
 for(const row of report.rows)for(const e of row.sourceEvidence){
  let f=cache.get(e.path);
  if(!f){
   const source=readFileSync(new URL('../'+e.path,import.meta.url),'utf8');
   const sha=createHash('sha1').update('blob '+Buffer.byteLength(source)+'\0'+source).digest('hex');
   f={sha,lines:source.split('\n')};
   cache.set(e.path,f);
  }
  assert.equal(f.sha,e.blobSha,'stale code SHA '+e.path);
  assert.equal(f.lines[e.line-1]?.trim().slice(0,350),e.exactExcerpt,'stale line '+e.path+':'+e.line);
  verified++;
 }
 assert.equal(verified,report.sourceAnchors);
});

test('four new FAQs stay grounded in public privacy/trust text and are regression indexed',()=>{
 const guide=readFileSync(new URL('../lib/usage-guides/admin.ts',import.meta.url),'utf8');
 const q=load('usage-guide-questions.json');
 assert.deepEqual(report.proposedFaqIds,[908,915,917,920]);
 for(const id of report.proposedFaqIds){
  const row=report.rows.find(x=>x.id===id);
  assert.ok(guide.includes("q:'"+row.question+"'"),'missing FAQ '+id);
  assert.ok(q.cases.some(x=>x.question===row.question&&x.guide==='privacidad-y-exportacion-de-datos'),
   'missing regression '+id);
 }
 assert.ok(guide.includes('no hay un plazo único confirmado'));
 assert.ok(guide.includes('No se confirma una región exacta'));
 assert.ok(guide.includes('no se anuncia una certificación ISO'));
 assert.ok(!report.rows.find(x=>x.id===904).guideDraftInPr,'no false TLS guide');
 assert.ok(!report.rows.find(x=>x.id===914).guideDraftInPr,'no false backup guide');
});
