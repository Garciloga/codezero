import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {siteAnswerTrained} from '../lib/nara/site-retrieval-v2.mjs';
import {guidePages} from './helpers/usage-guides-corpus.mjs';
import {knownMismatchedQuestionSources,knownMismatchedSource}
 from '../lib/nara/known-mismatched-question-sources.mjs';

const bank=JSON.parse(readFileSync(
 new URL('../docs/nara/customer-questions-1000.json',import.meta.url),'utf8'));

test('87 assistant-identified source collisions are an exact subset of question-only bank',()=>{
 assert.equal(knownMismatchedQuestionSources.length,87);
 assert.equal(new Set(knownMismatchedQuestionSources.map(row=>row.id)).size,87);
 for(const row of knownMismatchedQuestionSources){
  assert.equal(bank.cases[row.id-1].id,row.id);
  assert.equal(bank.cases[row.id-1].question,row.question);
  assert.match(row.sourceUrl,/^https:\/\/garciloga\.com\/guias\/[a-z-]+$/);
  assert.ok(typeof row.reason==='string'&&row.reason.length>=25);
  assert.equal(knownMismatchedSource(row.question,row.sourceUrl),row.id);
  assert.equal(knownMismatchedSource(row.question,'https://garciloga.com/guias/no-existe'),null);
  assert.equal(knownMismatchedSource(row.question+' diferente',row.sourceUrl),null);
 }
});

test('all 87 known mismatched answer candidates now abstain instead of citing a bad source',()=>{
 for(const row of knownMismatchedQuestionSources){
  const result=siteAnswerTrained(guidePages,row.question);
  assert.equal(result.status,'insufficient_evidence','question '+row.id);
  assert.deepEqual(result.sources,[],'question '+row.id);
 }
});

test('the curated source guard does not blanket-block unrelated general support questions',()=>{
 const examples=[
  ['¿Cómo checo mi entrada?','registrar-asistencia'],
  ['¿Cómo pido vacaciones?','pedir-vacaciones'],
  ['¿Cómo recupero una contraseña olvidada?','recuperar-contrasena'],
  ['¿Cómo subo un documento?','mis-documentos']
 ];
 for(const [question,slug] of examples){
  const answer=siteAnswerTrained(guidePages,question);
  assert.equal(answer.status,'grounded_excerpt',question);
  assert.equal(answer.sources[0]?.url,'https://garciloga.com/guias/'+slug);
 }
});

test('curation cannot be silently confused with verified customer answers',()=>{
 // This table is for negative QA only, not training pairs.
 assert.ok(knownMismatchedQuestionSources.every(row=>
  !('correctAnswer' in row)&&!('verifiedCorrect' in row)&&
  !('productionApproved' in row)));
});
