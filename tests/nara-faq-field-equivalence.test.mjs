import test from 'node:test';
import assert from 'node:assert/strict';
import {usageGuides} from '../lib/public-usage-guides.ts';
import {equivalentFieldInstructions} from '../lib/nara/faq-field-equivalence.mjs';
import {publicNeuralCorpus,hash} from '../scripts/lib/nara-neural-dataset.mjs';
import {buildSelectorVocabulary,SELECTOR_VERSION} from '../lib/nara/neural-selector.mjs';
import {initializeSelector} from '../lib/nara/neural-selector-training.mjs';
import {buildFaqEvidence,proposeSupplementalFaqAnswer} from '../lib/nara/neural-faq-rescue.mjs';
const a={answer:usageGuides.find(g=>g.slug==='corregir-asistencia').faqs[0].a};
const b={answer:usageGuides.find(g=>g.slug==='registrar-asistencia').faqs[2].a};
test('literal ordered instructions share fields and button while allowing additional field details',()=>{
 const before=JSON.stringify([a,b]);assert.equal(equivalentFieldInstructions(a,b),true);
 assert.equal(equivalentFieldInstructions(b,a),true);assert.equal(JSON.stringify([a,b]),before);
});
test('quantities, conditions, different buttons and changed field order block equivalence',()=>{
 for(const answer of [b.answer.replace('Solicitar corrección','Enviar solicitud'),
  'Solo '+b.answer,b.answer+' Debe ser antes de hoy.',b.answer+' Hay 3 días.',
  b.answer.replace('fecha y hora','hora y fecha'),b.answer.replace('y el motivo','')])
  assert.equal(equivalentFieldInstructions(a,{answer}),false,answer);
 assert.equal(equivalentFieldInstructions(a,{answer:'Elige fecha y hora y pulsa «Solicitar corrección».'}),false);
});
const {pages,sources,corpusHash}=publicNeuralCorpus(),vocabulary=buildSelectorVocabulary(pages.map(p=>p.text));
const records=usageGuides.flatMap(g=>g.faqs.map((f,faqIndex)=>({url:'https://garciloga.com/guias/'+g.slug,question:f.q,answer:f.a,faqIndex})));
function fixture(slug,bias=12){
 const model=initializeSelector(vocabulary.terms.length,sources.length,{hidden:1});model.weights.fill(0);
 model.weights[model.weights.length-sources.length+sources.findIndex(s=>s.url.endsWith('/'+slug))]=bias;
 return {version:SELECTOR_VERSION,model,vocabulary,sources,weightsHash:hash(model.weights),provenance:{corpusHash}};
}
const q='¿Qué información debo indicar al pedir una corrección de asistencia?';
test('equivalent evidence still requires the accepted neural source and returns one literal FAQ',()=>{
 const primary=fixture('onboarding-primeros-pasos'),candidate=fixture('corregir-asistencia');
 const result=proposeSupplementalFaqAnswer(primary,candidate,pages,records,q,undefined,undefined,{audienceAware:true});
 assert.equal(result.answer.status,'grounded_excerpt');assert.equal(result.reason,'equivalent_literal_field_instructions');
 assert.equal(result.answer.answer,a.answer);assert.equal(result.answer.sources.length,1);
 for(const bad of [fixture('onboarding-primeros-pasos'),fixture('corregir-asistencia',0)])
  assert.equal(proposeSupplementalFaqAnswer(primary,bad,pages,records,q,undefined,undefined,{audienceAware:true}).answer.status,'insufficient_evidence');
});
test('stale tied evidence and forged indexes cannot resolve ambiguity',()=>{
 const primary=fixture('onboarding-primeros-pasos'),candidate=fixture('corregir-asistencia'),index=buildFaqEvidence(candidate,pages,records);
 const stale=pages.map(p=>p.url.endsWith('/registrar-asistencia')?{...p,text:p.text+' Changed public content.'}:p);
 assert.equal(proposeSupplementalFaqAnswer(primary,candidate,stale,records,q,undefined,index,{audienceAware:true}).answer.status,'insufficient_evidence');
 assert.equal(proposeSupplementalFaqAnswer(primary,candidate,pages,records,q,undefined,{}, {audienceAware:true}).answer.status,'insufficient_evidence');
});
