import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {usageGuides} from '../lib/public-usage-guides.ts';
import {normalizeText} from '../lib/nara/site-brain.mjs';

const load=name=>JSON.parse(readFileSync(new URL('../docs/nara/'+name,import.meta.url),'utf8'));
const audit=load('NARA_1000_BLOCK21_EXACT_FAQ_ALIGNMENT.json');
const bank=load('customer-questions-1000.json');
const regression=load('usage-guide-questions.json');

test('local 1000-question bank has exactly 14 explicitly matched FAQ texts, not 14 certifications',()=>{
 assert.equal(bank.cases.length,1000);
 assert.equal(audit.totalBank,1000);
 assert.equal(usageGuides.length,72); // bloque 3: +5 guías (incl. evaluacion-de-desempeno) (retroalimentación externa, verificación de antecedentes y sus guías para personas externas); rediseño móvil A: +1 guía (navegar-en-el-celular); block 23: +3 guides merged from main
 assert.equal(audit.guideCount,63);
 assert.equal(usageGuides.reduce((n,g)=>n+g.faqs.length,0),352); // bloque 3: +26 FAQ; rediseño móvil A: +6 FAQ; block 23: 302 + 18 FAQ merged from main
 assert.equal(audit.faqCount,302);
 assert.equal(regression.cases.length,175); // bloque 3: +13; rediseño móvil A: +4; block 23: +12 regression cases merged from main
 assert.equal(audit.regressionCaseCount,146);
 assert.equal(audit.bankQuestionsWithExactFaq,14);
 assert.equal(audit.otherBankQuestionsNotExactFaq,986);
 assert.equal(audit.independentlyCertified,0);
 assert.equal(audit.liveGuideVerified,0);
 assert.equal(audit.runtimeRetrievalRun,false);
 assert.equal(audit.semanticQualityReviewed,false);
 const faqByQuestion=new Map(usageGuides.flatMap(g=>g.faqs.map(f=>[normalizeText(f.q),g.slug])));
 assert.equal(faqByQuestion.size,usageGuides.reduce((n,g)=>n+g.faqs.length,0),'duplicate authored FAQ');
 const matched=bank.cases.flatMap(c=>faqByQuestion.has(normalizeText(c.question))?[{id:c.id,slug:faqByQuestion.get(normalizeText(c.question))}]:[]);
 assert.deepEqual(matched,audit.rows.map(r=>({id:r.id,slug:r.guideSlug})));
 assert.deepEqual(matched.map(r=>r.id),[161,221,222,223,224,227,235,243,245,905,908,915,917,920]);
 for(const r of audit.rows){
  assert.equal(r.question,bank.cases[r.id-1].question);
  assert.equal(r.sourceGuideUrl,'https://garciloga.com/guias/'+r.guideSlug);
  assert.equal(r.liveGuideVerified,false);
  assert.equal(r.independentlyCertified,false);
  assert.equal(r.retrievalVerified,false);
  assert.equal(r.semanticQualityVerified,false);
 }
});

test('the 14 matched FAQ source lines and all five guide source blobs did not drift',()=>{
 const cache=new Map();
 for(const file of audit.guideFiles){
  const source=readFileSync(new URL('../'+file.path,import.meta.url),'utf8');
  const sha=createHash('sha1').update('blob '+Buffer.byteLength(source)+'\0'+source).digest('hex');
  assert.equal(sha,file.blobSha,'stale guide file: '+file.path);
  cache.set(file.path,{lines:source.split('\n'),sha});
 }
 for(const r of audit.rows){
  const guide=cache.get(r.sourceFile);
  assert.equal(guide.sha,r.guideBlobSha);
  assert.equal(guide.lines[r.sourceLine-1]?.trim().slice(0,350),r.sourceLineExcerpt,
   'FAQ line moved: '+r.id);
 }
});

test('the old incorrect source for #221 stays blocked as a specific pair',()=>{
 const target=audit.rows.find(r=>r.id===221);
 assert.equal(target.guideSlug,'administrar-contratos-laborales');
 assert.notEqual(target.sourceGuideUrl,'https://garciloga.com/guias/editar-perfil');
});
