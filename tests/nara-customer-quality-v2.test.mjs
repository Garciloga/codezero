import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {buildCharacterCandidate,classifyCharacterTopic,characterFeatures}
 from '../scripts/lib/nara-customer-intents-v2.mjs';
import {auditVerbatim,makeReviewRecord,reviewCsv,reviewRisk,reviewPriority}
 from '../scripts/lib/nara-customer-evidence.mjs';

const bank=JSON.parse(readFileSync(new URL('../docs/nara/customer-questions-1000.json',import.meta.url),'utf8'));

test('character classifier improves offline topic accuracy without using Q/A labels',()=>{
 const c=buildCharacterCandidate(bank);
 assert.deepEqual(c.validation,{training:800,heldOut:200,correct:83,accuracy:0.415,
  method:'last_four_per_category'});
 assert.equal(c.model.groups.length,50);
 assert.equal(c.model.trainingCount,1000);
 // 6230 came from the block 2 isolated prototype; first real Node run (block 22) measures 6943.
 assert.equal(c.model.featureCount,6943);
 assert.equal(c.restrictions.productionApproved,false);
 assert.equal(c.restrictions.factualAnswers,false);
 assert.equal(c.restrictions.neuralReranker,false);
 assert.equal(c.restrictions.autoPublish,false);
 const prediction=classifyCharacterTopic('¿Cómo pido vacaciones?',c.model);
 assert.ok(prediction.categoryId>=1&&prediction.categoryId<=50);
 assert.ok(Number.isFinite(prediction.vocabularyCoverage));
 assert.match(prediction.caution,/not a factual answer/i);
 assert.ok(characterFeatures('Contraseña').length>0);
});

test('cited excerpts must really exist in cited guide, not merely seem relevant',()=>{
 const pages=[{url:'https://garciloga.com/guias/pedir-vacaciones',text:
  '¿Cómo pido vacaciones? Abre la sección Pedir días y envía tu solicitud.'}];
 const valid={status:'grounded_excerpt',answer:
  '¿Cómo pido vacaciones? Abre la sección Pedir días y envía tu solicitud.',
  sources:[{url:pages[0].url}]};
 assert.equal(auditVerbatim(valid,pages).status,'verbatim_source_match');
 assert.equal(auditVerbatim({...valid,answer:'Debes escribirle a soporte'},pages).status,'excerpt_not_found');
 assert.equal(auditVerbatim({...valid,sources:[]},pages).status,'missing_citation');
 assert.equal(auditVerbatim({...valid,sources:[{url:'https://example.com/steal'}]},pages).status,'untrusted_source');
 assert.equal(auditVerbatim({status:'insufficient_evidence',sources:[]},pages).status,'not_applicable');
 assert.equal(auditVerbatim({...valid,notice:'No hay precio publicado.',
  answer:'No hay precio publicado.\n'+valid.answer},pages).status,'verbatim_source_match');
 const segments={status:'grounded_excerpt',
  segments:[{url:pages[0].url,text:'Abre la sección Pedir días'}],
  sources:[{url:pages[0].url}]};
 assert.equal(auditVerbatim(segments,pages).status,'verbatim_source_match');
 assert.equal(auditVerbatim({...segments,segments:[{url:'https://example.com',text:'X'}]},pages).status,'excerpt_not_found');
});

test('review queue has no implicit positive correctness labels and prioritizes risk',()=>{
 const question={id:1,categoryId:48,question:'¿Cuánto cuesta un plan?'};
 const response={status:'grounded_excerpt',
  answer:'No existe prueba en la fuente.',sources:[{url:'https://garciloga.com/guias/planes'}]};
 const row=makeReviewRecord(question,response,[]);
 assert.equal(row.reviewed,false);
 assert.equal(row.humanAnswerLabel,null);
 assert.equal(row.humanSourceLabel,null);
 assert.equal(row.reviewPriority,0);
 assert.ok(row.riskFlags.includes('commercial_facts'));
 assert.ok(reviewRisk('¿Cuál es el precio?',47).includes('commercial_facts'));
 assert.equal(reviewPriority({...row,auditStatus:'not_applicable',riskFlags:[]}),3);
 const csv=reviewCsv([{...row,question:'=IMPORTRANGE("secret")'}]);
 assert.match(csv,/'=IMPORTRANGE/);
});
