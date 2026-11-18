import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {usageGuides} from '../lib/public-usage-guides.ts';
import {siteAnswerTrained} from '../lib/nara/site-retrieval-v2.mjs';
import {guidePages} from './helpers/usage-guides-corpus.mjs';

const file=relative=>JSON.parse(readFileSync(new URL(relative,import.meta.url),'utf8'));
const suite=file('../docs/nara/paraphrase-shadow-v1.json');
const bank=file('../docs/nara/customer-questions-1000.json');
const regression=file('../docs/nara/usage-guide-questions.json');
const development=file('../docs/nara/neural-challenge-v1.json');
const normalize=s=>String(s??'').normalize('NFKD').replace(/[\u0300-\u036f]/g,'')
 .toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
const guideBySlug=new Map(usageGuides.map(g=>[g.slug,g]));

test('29 paraphrases are source-backed and distinct from known development questions',()=>{
 assert.equal(suite.cases.length,29);
 assert.equal(suite.blind,false);
 assert.equal(suite.independentHumanReviewed,false);
 const previouslyUsed=new Set([...bank.cases,...regression.cases,...development.cases]
  .map(x=>normalize(x.question)));
 const names=new Set();
 for(const row of suite.cases){
  const question=normalize(row.question);
  assert.ok(question&&!previouslyUsed.has(question),row.question);
  assert.ok(!names.has(question),'shadow duplicate: '+row.id);
  names.add(question);
  assert.ok(guideBySlug.get(row.guide)?.faqs?.[row.faqIndex],
   'expected public FAQ missing: '+row.id);
 }
});

test('shadow evaluation stays read-only and does not teach Nara the expected answer',()=>{
 for(const row of suite.cases){
  const answer=siteAnswerTrained(guidePages,row.question);
  assert.ok(['grounded_excerpt','insufficient_evidence'].includes(answer.status));
  assert.equal(answer.generative,false);
 }
 // Do not assert accuracy here: the shadow metrics are diagnostic and the
 // FAQ retriever currently fails most paraphrases. A future proposal needs
 // a distinct, truly independent human-reviewed evaluation set.
});
