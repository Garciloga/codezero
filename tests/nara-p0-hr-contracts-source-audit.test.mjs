import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';

const load=(path)=>JSON.parse(readFileSync(new URL('../docs/nara/'+path,import.meta.url),'utf8'));
const report=load('NARA_P0_HR_CONTRACTS_SOURCE_AUDIT.json');
const queue=load('NARA_ABSTENTION_REVIEW_QUEUE.json');

test('all 20 contract P0 abstentions have code-review notes but no fabricated certification',()=>{
 const original=queue.rows.filter(r=>r.priority==='P0_PRIVACY' && r.category==='Contratos laborales');
 assert.equal(original.length,20);
 assert.equal(report.total,20);
 assert.equal(report.sourceAnchors,163);
 assert.equal(report.independentlyCertified,0);
 assert.equal(report.nodeSuiteRun,false);
 assert.equal(report.liveSiteVerified,false);
 assert.deepEqual(report.byClassification,{
  DOCUMENTED_PATH:10,
  LIMITED_OR_DISTINCT_FLOW:8,
  NOT_CONFIRMED:2,
 });
 assert.deepEqual(report.rows.map(r=>r.id),original.map(r=>r.id));
 assert.deepEqual(report.rows.filter(r=>r.codeClassification==='NOT_CONFIRMED').map(r=>r.id),[230,238]);
 assert.deepEqual(report.faqDraftIds,[221,222,223,224,227,235]);
 for(const item of report.rows){
  const o=original.find(r=>r.id===item.id);
  assert.equal(item.question,o.question);
  assert.equal(item.originalLane,o.lane);
  assert.equal(item.guidesPublishedVerified,false);
  assert.equal(item.authenticatedFlowVerified,false);
  assert.equal(item.tenantIsolationVerified,false);
  assert.equal(item.certified,false);
  assert.equal(item.decision,null);
  assert.deepEqual(item.independentReviewers,[]);
  assert.ok(item.codeEvidence.length>0);
 }
});

test('each of the 163 source excerpts is tied to the exact current Git blob and code line',()=>{
 const cache=new Map();
 let total=0;
 for(const row of report.rows)for(const e of row.codeEvidence){
  let f=cache.get(e.path);
  if(!f){
   const source=readFileSync(new URL('../'+e.path,import.meta.url),'utf8');
   const sha=createHash('sha1').update('blob '+Buffer.byteLength(source)+'\0'+source).digest('hex');
   f={sha,lines:source.split('\n')};
   cache.set(e.path,f);
  }
  assert.equal(e.blobSha,f.sha,'stale file: '+e.path);
  assert.equal(e.exactExcerpt,f.lines[e.line-1]?.trim().slice(0,350),'stale code #'+row.id+' '+e.path+':'+e.line);
  total++;
 }
 assert.equal(total,report.sourceAnchors);
});

test('contract guide has six grounded FAQs and retains legal/signature caveats',()=>{
 const guide=readFileSync(new URL('../lib/usage-guides/admin.ts',import.meta.url),'utf8');
 assert.ok(guide.includes("slug:'administrar-contratos-laborales'"));
 for(const item of report.rows.filter(r=>r.guideDraftInPr)){
  assert.ok(guide.includes("q:'"+item.question+"'"),'missing FAQ #'+item.id);
 }
 assert.ok(guide.includes('La carga del archivo no crea ni valida una firma.'));
 assert.ok(guide.includes('Un gerente o supervisor no obtiene acceso por ser responsable del equipo.'));
 assert.ok(guide.includes('no debe confundirse con e.firma o firma laboral certificada'));
 const regression=load('usage-guide-questions.json');
 const added=regression.cases.filter(x=>x.guide==='administrar-contratos-laborales');
 assert.equal(added.length,3);
 for(const x of added) assert.ok(guide.includes("q:'"+x.question+"'"));
});
