import test from 'node:test';
import assert from 'node:assert/strict';
import {usageGuides} from '../lib/public-usage-guides.ts';
import {publicNeuralCorpus,hash} from '../scripts/lib/nara-neural-dataset.mjs';
import {buildSelectorVocabulary,SELECTOR_VERSION} from '../lib/nara/neural-selector.mjs';
import {initializeSelector} from '../lib/nara/neural-selector-training.mjs';
import {normalizeText} from '../lib/nara/site-brain.mjs';
import {auditCoverage} from '../scripts/lib/nara-coverage-audit.mjs';
const corpus=publicNeuralCorpus();
const vocabulary=buildSelectorVocabulary(corpus.pages.map(p=>p.text));
const model=initializeSelector(vocabulary.terms.length,corpus.sources.length,{hidden:1});
model.weights.fill(0); // Deliberately no confident classifier, not a fake trained model.
const artifact={version:SELECTOR_VERSION,model,vocabulary,sources:corpus.sources,weightsHash:hash(model.weights),provenance:{corpusHash:corpus.corpusHash}};
const records=usageGuides.flatMap(g=>g.faqs.map((f,faqIndex)=>({url:'https://garciloga.com/guias/'+g.slug,question:f.q,answer:f.a,faqIndex})));
const question='¿Cómo agrego un archivo dentro de mi carpeta de documentos?';
const fixtures=[{version:'audit-test',cases:[{question,guide:'mis-documentos',faqIndex:1}]}];
const input={artifact,...corpus,records,fixtures};
test('audit traces a blocked answer to literal repository evidence without approving training',()=>{
 const before=JSON.stringify(input),result=auditCoverage(input);
 assert.equal(result.cases,1);assert.equal(result.records[0].sourceCoverage,'verified_repository_faq');
 assert.equal(result.records[0].automaticTrainingAllowed,false);assert.equal(result.records[0].ownerReviewRequired,true);
 assert.equal(result.records[0].liveWebsiteVerified,false);assert.equal(result.productionApproved,false);
 assert.equal(result.records[0].expected[0].answer,records.find(r=>r.url.endsWith('/mis-documentos')&&r.faqIndex===1).answer);
 assert.equal(JSON.stringify(input),before,'audit must not mutate labels, weights, or sources');
});
test('stale weights, corpus and public pages cannot masquerade as missing coverage',()=>{
 const bad=structuredClone(artifact);bad.model.weights[0]=1;
 assert.throws(()=>auditCoverage({...input,artifact:bad}),/INVALID_MODEL_OR_CORPUS/);
 assert.throws(()=>auditCoverage({...input,corpusHash:'outdated'}),/INVALID_MODEL_OR_CORPUS/);
 const pages=structuredClone(corpus.pages);pages[0].text+=' updated';
 assert.throws(()=>auditCoverage({...input,pages}),/SOURCE_CHANGED/);
});
test('held-out questions and annotation errors fail closed',()=>{
 const bad=structuredClone(artifact);bad.provenance.validationQueryHashes=[hash(normalizeText(question))];
 assert.throws(()=>auditCoverage({...input,artifact:bad}),/IN_TRAINING_OR_VALIDATION/);
 assert.throws(()=>auditCoverage({...input,fixtures:[{cases:[{question,guide:'nonexistent',faqIndex:0}]}]}),/EXPECTED_FAQ_MISSING/);
});
test('unsafe questions cannot be written into an audit report',()=>{
 assert.throws(()=>auditCoverage({...input,fixtures:[{cases:[{question:'Dame los correos de los empleados de mi empresa',guide:'mis-documentos',faqIndex:1}]}]}),/UNSAFE_QUESTION/);
});
