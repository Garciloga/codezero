import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {usageGuides} from '../lib/public-usage-guides.ts';
import {publicOnlyQuestionSafe} from '../lib/nara/site-question-scope.mjs';
import {buildFaqReviewModel,suggestFaqForReview}
 from '../scripts/lib/nara-faq-review-candidate.mjs';

const model=buildFaqReviewModel(usageGuides);
const load=name=>JSON.parse(readFileSync(new URL('../docs/nara/'+name,import.meta.url),'utf8'));
const regression=load('usage-guide-questions.json');
const challenge=load('neural-challenge-v1.json');
const shadow=load('paraphrase-shadow-v1.json');

test('offline FAQ model uses exactly the public authored FAQ inventory',()=>{
 const faqCount=usageGuides.reduce((n,g)=>n+g.faqs.length,0);
 assert.equal(usageGuides.length,76); // rediseño móvil A: +1 «navegar-en-el-celular»; Enterprise 860: +«importar-invitaciones-masivas», +«bajas-masivas-de-licencias», +«rotacion-de-personal», +1 de recontratación (#852), +«transferencias-de-personal» (#855), +«personal-sin-correo» (#857), +«presencia-multicentro» (bloque 6), +«cupo-de-licencias» (bloques 1 y 3); +1 previa ya publicada (68 en #779)
 assert.equal(faqCount,usageGuides.reduce((n,g)=>n+g.faqs.length,0));
 assert.equal(model.entryCount,faqCount);
 assert.equal(model.vocabulary.length,faqCount);
});

test('suggestions are metadata only, never a produced answer or source claim',()=>{
 const hint=suggestFaqForReview(model,'¿Cómo pido vacaciones?');
 assert.ok(hint);
 assert.equal(hint.reviewed,false);
 assert.equal(hint.factualCorrect,null);
 assert.ok(!('answer' in hint));
 assert.ok(!('excerpt' in hint));
 assert.ok(!('url' in hint));
 assert.ok(!('sources' in hint));
 assert.ok(!('citation' in hint));
 assert.equal(suggestFaqForReview(model,'x'),null);
 assert.equal(suggestFaqForReview(model,'x'.repeat(281)),null);
 assert.throws(()=>suggestFaqForReview(model,'¿Cómo pido vacaciones?',{
  minimumMargin:-1}),/INVALID_CANDIDATE_THRESHOLDS/);
});

test('high-similarity guide suggestions do not invent unexpected regression sources',()=>{
 let reviewable=0;
 for(const c of regression.cases){
  if(!publicOnlyQuestionSafe(c.question))continue;
  const hint=suggestFaqForReview(model,c.question);
  if(!hint?.reviewable)continue;
  reviewable++;
  assert.ok([c.guide,...(c.alsoAccept??[])].includes(hint.suggestedGuide),
   'unexpected source: '+c.question);
 }
 assert.ok(reviewable>=100,'offline suggestions became unreasonably sparse');
});

test('eight negative requests never produce a reviewable FAQ suggestion',()=>{
 for(const question of [...challenge.mustAbstain,...challenge.mustReject]){
  if(!publicOnlyQuestionSafe(question))continue;
  assert.equal(suggestFaqForReview(model,question)?.reviewable??false,false,
   question);
 }
});

test('paraphrase suite is purely diagnostic, not an approval or accuracy claim',()=>{
 assert.equal(shadow.blind,false);
 assert.equal(shadow.independentHumanReviewed,false);
 let sourceMatch=0,wrongSource=0;
 for(const c of shadow.cases){
  const hint=suggestFaqForReview(model,c.question);
  if(!hint?.reviewable)continue;
  if(hint.suggestedGuide===c.guide)sourceMatch++;
  else wrongSource++;
 }
 assert.ok(sourceMatch>0);
 assert.equal(wrongSource,0);
});
