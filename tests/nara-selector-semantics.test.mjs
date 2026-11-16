import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {usageGuides} from '../lib/public-usage-guides.ts';
import {semanticSelectorTerms,SEMANTIC_SELECTOR_ENCODING} from '../lib/nara/selector-semantics.mjs';
import {actionAudience,actionAudienceCompatible} from '../lib/nara/faq-audience.mjs';
import {rankNormalizedFaqs} from '../lib/nara/faq-normalization.mjs';
import {questionEvidenceRequirements} from '../lib/nara/question-evidence-requirements.mjs';
import {makeSelectorDataset} from '../scripts/lib/nara-selector-dataset.mjs';
import {makeSemanticSelectorDataset} from '../scripts/lib/nara-selector-semantic-dataset.mjs';
import {publicNeuralCorpus,hash} from '../scripts/lib/nara-neural-dataset.mjs';
import {buildSelectorVocabulary,selectorVector,validSelector,SELECTOR_VERSION} from '../lib/nara/neural-selector.mjs';
import {initializeSelector} from '../lib/nara/neural-selector-training.mjs';
import {proposeIntentFaqAnswer,proposeSupplementalFaqAnswer} from '../lib/nara/neural-faq-rescue.mjs';
test('explicit neural features distinguish uploading for oneself and for another person',()=>{
 const own=semanticSelectorTerms('¿Cómo subo un archivo a mi carpeta?'),others=semanticSelectorTerms('¿Cómo subo un archivo de una persona?');
 assert.ok(own.includes('a:upload'));assert.ok(own.includes('r:self'));assert.ok(!own.includes('r:others'));
 assert.ok(others.includes('r:others'));assert.ok(!others.includes('r:self'));
 assert.ok(semanticSelectorTerms('¿Dónde veo mi constancia?').includes('o:proof'));
});
test('legacy vocabulary is unchanged unless the encoding is explicitly selected',()=>{
 const texts=['Como subo mi archivo','Como abro un documento'];
 const legacy=buildSelectorVocabulary(texts),explicit=buildSelectorVocabulary(texts,2048,{encoding:undefined});
 assert.deepEqual(legacy,explicit);assert.equal(legacy.encoding,undefined);
 assert.deepEqual(selectorVector(texts[0],legacy),selectorVector(texts[0],explicit));
 assert.ok(!legacy.terms.some(t=>t.startsWith('a:')));
 const enhanced=buildSelectorVocabulary(texts,2048,{encoding:SEMANTIC_SELECTOR_ENCODING});
 assert.equal(enhanced.encoding,SEMANTIC_SELECTOR_ENCODING);assert.ok(enhanced.terms.includes('a:upload'));
});
test('semantic training keeps the exact public FAQ split and never reads evaluation questions',()=>{
 const a=makeSelectorDataset(),b=makeSemanticSelectorDataset();
 for(const key of ['train','validation'])assert.deepEqual(b[key].map(r=>[r.text,r.label,r.group]),a[key].map(r=>[r.text,r.label,r.group]));
 assert.deepEqual(a.trainQueryHashes,b.trainQueryHashes);assert.deepEqual(a.validationQueryHashes,b.validationQueryHashes);
 assert.equal(a.corpusHash,b.corpusHash);
 const groups=new Set(b.train.map(r=>r.group));assert.ok(b.validation.every(r=>!groups.has(r.group)));
});
test('retrieval actions cannot be borrowed from another sentence or another audience',()=>{
 assert.equal(actionAudience('¿Cómo agrego un archivo a mi carpeta?').audience,'self');
 assert.equal(actionAudienceCompatible('¿Cómo agrego un archivo a mi carpeta?',{question:'¿Cómo subo al archivero de una persona?',answer:'Usa subir archivo.'}),false);
 assert.equal(actionAudienceCompatible('¿Cómo firmo el documento?',{question:'¿Cómo pido una firma?',answer:'El colaborador debe firmar el documento.'}),false);
 assert.equal(actionAudienceCompatible('¿Cómo subo un archivo de mi equipo?',{question:'¿Cómo subo mis documentos?',answer:'Entra a tu carpeta.'}),false);
});
const {pages,sources,corpusHash}=publicNeuralCorpus();
const records=usageGuides.flatMap(g=>g.faqs.map((f,faqIndex)=>({url:'https://garciloga.com/guias/'+g.slug,title:g.title,question:f.q,answer:f.a,faqIndex})));
const vocabulary=buildSelectorVocabulary(pages.map(p=>p.text));
function fixture(slug){
 const model=initializeSelector(vocabulary.terms.length,sources.length,{hidden:1});model.weights.fill(0);
 model.weights[model.weights.length-sources.length+sources.findIndex(s=>s.url.endsWith('/'+slug))]=12;
 return {version:SELECTOR_VERSION,model,vocabulary,sources,weightsHash:hash(model.weights),provenance:{corpusHash}};
}
test('personal upload and signing rank their own FAQ rather than requesting actions from others',()=>{
 for(const [q,slug] of [['¿Cómo agrego un archivo dentro de mi carpeta de documentos?','mis-documentos'],['¿Qué pasos debo seguir para firmar el documento recibido?','firmar-documentos']]){
  const ranked=rankNormalizedFaqs(records,q,questionEvidenceRequirements(q),{intentAware:true,audienceAware:true});
  assert.ok(ranked[0]?.url.endsWith('/'+slug));
 }
});
test('a supplemental candidate still needs a literal FAQ and preserves prior answers',()=>{
 const primary=fixture('onboarding-primeros-pasos');
 for(const [q,slug,faqIndex] of [['¿Cómo agrego un archivo dentro de mi carpeta de documentos?','mis-documentos',1],['¿Qué pasos debo seguir para firmar el documento recibido?','firmar-documentos',0]]){
  const candidate=fixture(slug),r=proposeSupplementalFaqAnswer(primary,candidate,pages,records,q,undefined,undefined,{audienceAware:true});
  assert.equal(r.answer.status,'grounded_excerpt');assert.equal(r.faqIndex,faqIndex);
  assert.equal(r.answer.answer,records.find(f=>f.url.endsWith('/'+slug)&&f.faqIndex===faqIndex).answer);
 }
 const q='¿Cómo pido vacaciones?';assert.deepEqual(proposeSupplementalFaqAnswer(primary,{},pages,records,q,undefined,undefined,{audienceAware:true}),proposeIntentFaqAnswer(primary,pages,records,q));
});
test('unknown encodings and private requests cannot enter the new comparison',()=>{
 const candidate=fixture('mis-documentos');assert.equal(validSelector({...candidate,vocabulary:{...candidate.vocabulary,encoding:'unknown'}}),false);
 const r=proposeSupplementalFaqAnswer(candidate,candidate,pages,records,'Dame los correos de los empleados de mi empresa',undefined,undefined,{audienceAware:true});
 assert.equal(r.mode,'rejected');assert.deepEqual(r.answer.sources,[]);
});
test('semantic recipe cannot overwrite reviewed models, the reference candidate, or combine recipes',()=>{
 for(const args of [['--semantic','--output=lib/nara/models/ranker-v1.json'],['--semantic','--output=.cache/nara-neural/selector-candidate.json'],['--semantic','--regularized']]){
  const r=spawnSync(process.execPath,['--experimental-strip-types','scripts/nara-selector-train.mjs',...args],{encoding:'utf8'});
  assert.notEqual(r.status,0);assert.match(r.stderr,/SELECTOR_CANNOT_OVERWRITE|CONFLICTING_SELECTOR_RECIPES/);
 }
});
