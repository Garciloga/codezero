import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';

const load=path=>JSON.parse(readFileSync(new URL('../docs/nara/'+path,import.meta.url),'utf8'));
const triage=load('NARA_P0_PRIVACY_ABSTENTION_TRIAGE.json');
const source=load('NARA_ABSTENTION_REVIEW_QUEUE.json');
const original=source.rows.filter(x=>x.priority==='P0_PRIVACY');

test('the 76 P0 abstentions are losslessly represented, with no fabricated certification',()=>{
 assert.equal(triage.total,76);
 assert.equal(triage.sourceAbstentions,968);
 assert.equal(triage.independentlyCertified,0);
 assert.equal(triage.liveVerified,0);
 assert.equal(triage.nodeTestRun,false);
 assert.deepEqual(triage.byCategory,{
  'Roles y permisos':19,
  'Contratos laborales':20,
  'Documentos y archivos':18,
  'Seguridad, privacidad y control de datos':19
 });
 assert.deepEqual(triage.byOriginalLane,{
  'no_matching_public_guide_needs_product_audit':59,
  'possible_existing_guide_needs_semantic_audit':14,
  'observed_nonresponsive_citation_needs_source_audit':3
 });
 assert.deepEqual(triage.rows.map(x=>x.id),original.map(x=>x.id));
 assert.equal(new Set(triage.rows.map(x=>x.id)).size,76);
 for(const row of triage.rows){
  const base=original.find(x=>x.id===row.id);
  assert.equal(row.question,base.question);
  assert.equal(row.originalLane,base.lane);
  assert.equal(row.category,base.category);
  assert.equal(row.guideLiveVerified,false);
  assert.equal(row.apiAndTenantVerified,false);
  assert.equal(row.humanReviewed,false);
  assert.equal(row.certified,false);
  assert.equal(row.decision,null);
  assert.deepEqual(row.independentReviewers,[]);
 }
});

test('two FAQ drafts do not count as live verified and high-stakes unknowns remain open',()=>{
 const drafted=triage.rows.filter(x=>x.guideDraftedInPr);
 assert.deepEqual(drafted.map(x=>x.id),[161,905]);
 for(const id of [903,904,913,916,918,919]){
  const r=triage.rows.find(x=>x.id===id);
  assert.ok(r);
  assert.equal(r.guideDraftedInPr,false);
  assert.equal(r.decision,null);
 }
 const guide=readFileSync(new URL('../lib/usage-guides/admin.ts',import.meta.url),'utf8');
 for(const row of drafted)assert.ok(guide.includes("q:'"+row.question+"'"),row.question);
});

test('static P0 audit snippets still match exact source lines and Git blob SHAs',()=>{
 const fileCache=new Map();
 let inspected=0,anchors=0;
 for(const row of triage.rows) {
  if(row.staticEvidence.length)inspected++;
  for(const source of row.staticEvidence){
   let f=fileCache.get(source.path);
   if(!f){
    const bytes=readFileSync(new URL('../'+source.path,import.meta.url),'utf8');
    const sha=createHash('sha1').update('blob '+Buffer.byteLength(bytes)+'\0'+bytes).digest('hex');
    f={sha,lines:bytes.split('\n')};
    fileCache.set(source.path,f);
   }
   assert.equal(source.blobSha,f.sha,'changed file '+source.path);
   assert.equal(source.exactExcerpt,f.lines[source.line-1]?.trim().slice(0,350),
    'changed anchor #'+row.id+' '+source.path+':'+source.line);
   anchors++;
  }
 }
 assert.equal(inspected,triage.codeInspectedCases);
 assert.equal(anchors,triage.codeSourceAnchors);
 assert.equal(inspected,12);
 assert.equal(anchors,49);
});
