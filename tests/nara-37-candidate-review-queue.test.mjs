import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {usageGuides,usageGuideText} from '../lib/public-usage-guides.ts';
import {publicSiteTextSafe} from '../lib/nara/site-evidence-safety.mjs';

const load=file=>JSON.parse(readFileSync(new URL(file,import.meta.url),'utf8'));
const queue=load('../docs/nara/NARA_37_CANDIDATE_EVIDENCE_QUEUE.json');
const bank=load('../docs/nara/customer-questions-1000.json');
const triage=load('../docs/nara/customer-1000-triage-20261116.json');
const publicGuides=new Map(usageGuides.map(g=>[
 'https://garciloga.com/guias/'+g.slug,usageGuideText(g)
]));
const clean=x=>String(x??'').replace(/\s+/gu,' ').trim();

test('37 candidate queue is a unique subset of the 1000-question bank',()=>{
 assert.equal(queue.rows.length,37);
 assert.equal(queue.total,37);
 assert.equal(queue.independentlyCertified,0);
 assert.equal(new Set(queue.rows.map(x=>x.id)).size,37);
 for(const row of queue.rows){
  assert.equal(row.question,bank.cases[row.id-1].question,'question #'+row.id);
  assert.equal(row.categoryId,bank.cases[row.id-1].categoryId);
  assert.equal(triage.rows[row.id-1].retrievalStatus,'grounded_excerpt');
  assert.equal(row.sourceUrl,triage.rows[row.id-1].citedUrl);
  assert.equal(row.certified,false);
 }
});

test('every candidate excerpt is literally in a committed public guide',()=>{
 for(const row of queue.rows){
  const source=publicGuides.get(row.sourceUrl);
  assert.ok(source,'missing guide for #'+row.id);
  assert.ok(clean(source).includes(clean(row.sourceExcerpt)),
   'excerpt not verbatim: #'+row.id);
  assert.ok(publicSiteTextSafe(row.sourceExcerpt),'unsafe candidate: #'+row.id);
 }
});

test('no candidate falsely claims live, feature, security or human verification',()=>{
 for(const row of queue.rows){
  assert.equal(row.sourceVerbatimInCommittedGuide,true);
  assert.equal(row.sourceUrlLiveVerified,false);
  assert.equal(row.actualUiFeatureVerified,false);
  assert.equal(row.crossTenantPrivacyVerified,false);
  assert.equal(row.semanticsIndependentlyVerified,false);
  assert.deepEqual(row.reviewers,[]);
  assert.equal(row.reviewDecision,null);
  assert.equal(row.certified,false);
 }
 assert.equal(queue.status,'CANDIDATE_ONLY_NO_INDEPENDENT_CERTIFICATION');
});
