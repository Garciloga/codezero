import test from 'node:test';
import assert from 'node:assert/strict';
import {candidateFaqPairFeatures,CANDIDATE_PAIR_FEATURES,CANDIDATE_PAIR_SCHEMA} from '../lib/nara/faq-pair-candidate-features.mjs';
import {prepareFaqPairQuestion,prepareFaqPairRecords,faqPairFeatures} from '../lib/nara/faq-pair-features.mjs';
import {makeFaqPairDataset} from '../scripts/lib/nara-faq-pair-dataset.mjs';
import {validFaqPairArtifact} from '../lib/nara/faq-pair-ranker.mjs';
const encode=(question,row)=>candidateFaqPairFeatures(prepareFaqPairQuestion(question),prepareFaqPairRecords([row])[0],question);
const row={question:'¿Dónde solicito vacaciones?',answer:'Abre Solicitudes y elige las fechas de tus vacaciones.',title:'Vacaciones',url:'https://garciloga.com/guias/pedir-vacaciones',faqIndex:0};
test('candidate preserves all twelve old features and emits bounded source-independent inputs',()=>{
 const question='¿Dónde solicito vacaciones?',prepared=prepareFaqPairRecords([row])[0],values=encode(question,row);
 assert.equal(values.length,18);assert.equal(CANDIDATE_PAIR_FEATURES.length,18);
 assert.deepEqual(values.slice(0,12),faqPairFeatures(prepareFaqPairQuestion(question),prepared));
 assert.ok(values.every(n=>Number.isFinite(n)&&n>=0&&n<=1));
 assert.deepEqual(values,encode(question,{...row,url:'https://other.invalid',faqIndex:987,user_id:'private'}));
});
test('bigrams retain word-order differences lost by the original bag of words',()=>{
 const question='archivo firma documento',a={...row,question:'archivo firma documento'},b={...row,question:'documento firma archivo'};
 const first=encode(question,a),second=encode(question,b);
 assert.deepEqual(first.slice(0,12),second.slice(0,12));assert.equal(first[15],1);assert.equal(second[15],0);
});
test('precision penalizes extra unrelated heading tokens without fabricating matches',()=>{
 const a=encode('documentos laborales',{...row,question:'documentos laborales'});
 const b=encode('documentos laborales',{...row,question:'documentos laborales vacaciones permisos'});
 assert.ok(a[12]>b[12]);assert.ok(encode('',{...row,title:'',question:'',answer:''}).every(Number.isFinite));
});
test('shared dataset hook preserves labels, groups and the original negative pairs',()=>{
 const old=makeFaqPairDataset(),candidate=makeFaqPairDataset({encodePair:candidateFaqPairFeatures});
 for(const key of ['train','validation']){
  assert.equal(old[key].length,candidate[key].length);
  for(let i=0;i<old[key].length;i++){
   assert.equal(old[key][i].label,candidate[key][i].label);assert.equal(old[key][i].group,candidate[key][i].group);
   assert.deepEqual(old[key][i].vector.values,candidate[key][i].vector.values.filter(([index])=>index<12));
  }
 }
 assert.deepEqual(old.trainQueryHashes,candidate.trainQueryHashes);assert.deepEqual(old.validationGroups,candidate.validationGroups);
 assert.throws(()=>makeFaqPairDataset({encodePair:null}),/INVALID_FAQ_PAIR_ENCODER/);
});
test('existing ranker cannot silently load the candidate schema',()=>{
 assert.equal(validFaqPairArtifact({version:'nara-faq-structure-experiment-v1',featureSchema:CANDIDATE_PAIR_SCHEMA}),false);
});
