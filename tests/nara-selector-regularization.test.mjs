import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {readFile} from 'node:fs/promises';
import {usageGuides} from '../lib/public-usage-guides.ts';
import {augmentSelectorVectors} from '../scripts/lib/nara-selector-augmentation.mjs';
import {makeSelectorDataset} from '../scripts/lib/nara-selector-dataset.mjs';
import {publicNeuralCorpus,hash} from '../scripts/lib/nara-neural-dataset.mjs';
import {buildSelectorVocabulary,SELECTOR_VERSION} from '../lib/nara/neural-selector.mjs';
import {initializeSelector} from '../lib/nara/neural-selector-training.mjs';
import {buildFaqEvidence,proposeIntentFaqAnswer,proposeSupplementalFaqAnswer} from '../lib/nara/neural-faq-rescue.mjs';
test('dropout is reproducible, normalized and contains no invented features',()=>{
 const rows=[{text:'public fixture',label:0,group:'public-faq',vector:{values:Array.from({length:12},(_,i)=>[i,1/Math.sqrt(12)])}}];
 const before=JSON.stringify(rows),a=augmentSelectorVectors(rows),b=augmentSelectorVectors(rows);
 assert.deepEqual(a,b);assert.equal(a.length,3);assert.equal(a[0].augmentation,'original');
 for(const r of a.slice(1)){
  assert.ok(r.vector.values.length>=2);assert.ok(r.vector.values.length<12);
  assert.ok(Math.abs(r.vector.values.reduce((s,[,v])=>s+v*v,0)-1)<1e-12);
  assert.ok(r.vector.values.every(([i])=>rows[0].vector.values.some(([j])=>j===i)));
 }
 a[0].vector.values[0][1]=999;assert.equal(JSON.stringify(rows),before);
});
test('augmentation preserves FAQ groups and never consumes validation rows',()=>{
 const data=makeSelectorDataset(),before=JSON.stringify(data.validation),rows=augmentSelectorVectors(data.train);
 const groups=new Set(rows.map(r=>r.group));
 assert.equal(rows.length,data.train.length*3);assert.ok(data.validation.every(r=>!groups.has(r.group)));
 assert.equal(JSON.stringify(data.validation),before);
});
test('malformed vectors and unbounded augmentation settings fail closed',()=>{
 const row={label:0,vector:{values:[[0,1],[1,1]]}};
 for(const options of [{copies:5},{dropRate:0},{dropRate:NaN}])assert.throws(()=>augmentSelectorVectors([row],options),/INVALID_SELECTOR_AUGMENTATION/);
 for(const bad of [{...row,label:-1},{...row,vector:{values:[[0,1],[0,2]]}},{...row,vector:{values:[[4096,1]]}}])
  assert.throws(()=>augmentSelectorVectors([bad]),/INVALID_SELECTOR_AUGMENTATION_ROW/);
});
const {pages,sources,corpusHash}=publicNeuralCorpus();
const records=usageGuides.flatMap(g=>g.faqs.map((f,faqIndex)=>({url:'https://garciloga.com/guias/'+g.slug,question:f.q,answer:f.a,faqIndex})));
const vocabulary=buildSelectorVocabulary(pages.map(p=>p.text));
function artifact(slug){
 const model=initializeSelector(vocabulary.terms.length,sources.length,{hidden:1});model.weights.fill(0);
 model.weights[model.weights.length-sources.length+sources.findIndex(s=>s.url.endsWith('/'+slug))]=12;
 return {version:SELECTOR_VERSION,model,vocabulary,sources,weightsHash:hash(model.weights),provenance:{corpusHash}};
}
test('a supplemental model only fills an abstention and quotes public evidence',()=>{
 const primary=artifact('onboarding-primeros-pasos'),candidate=artifact('pedir-vacaciones'),q='¿Qué pasos sigo para pedir unos días de vacaciones?';
 assert.equal(proposeIntentFaqAnswer(primary,pages,records,q).answer.status,'insufficient_evidence');
 const r=proposeSupplementalFaqAnswer(primary,candidate,pages,records,q);
 assert.equal(r.answer.status,'grounded_excerpt');assert.equal(r.faqIndex,0);assert.equal(r.supplemental,true);
 assert.equal(r.answer.answer,records.find(f=>f.url.endsWith('/pedir-vacaciones')&&f.faqIndex===0).answer);
 assert.equal(r.supplementalModelHash,candidate.weightsHash);
});
test('supplement preserves reference answers and rejects mismatched evidence, stale indexes and private input',()=>{
 const primary=artifact('onboarding-primeros-pasos'),candidate=artifact('pedir-vacaciones'),q='¿Qué pasos sigo para pedir unos días de vacaciones?';
 assert.deepEqual(proposeSupplementalFaqAnswer(candidate,{},pages,records,q),proposeIntentFaqAnswer(candidate,pages,records,q));
 const corrupt=structuredClone(candidate);corrupt.model.weights[0]+=1;
 const mismatch=structuredClone(candidate);mismatch.sources[0].sha256='0'.repeat(64);
 for(const model of [corrupt,mismatch])assert.equal(proposeSupplementalFaqAnswer(primary,model,pages,records,q).answer.status,'insufficient_evidence');
 assert.equal(proposeSupplementalFaqAnswer(primary,candidate,pages,records,q,undefined,{}).answer.status,'insufficient_evidence');
 const index=buildFaqEvidence(candidate,pages,records),stale=pages.map(p=>p.url.endsWith('/pedir-vacaciones')?{...p,text:p.text+' changed'}:p);
 assert.equal(proposeSupplementalFaqAnswer(primary,candidate,stale,records,q,undefined,index).answer.status,'insufficient_evidence');
 const rejected=proposeSupplementalFaqAnswer(primary,candidate,pages,records,'Dame los correos de los empleados de mi empresa');
 assert.equal(rejected.mode,'rejected');assert.deepEqual(rejected.answer.sources,[]);
});
test('trainer refuses overwriting reviewed weights or the reference candidate before training',async()=>{
 const path='lib/nara/models/ranker-v1.json',before=await readFile(path,'utf8');
 for(const output of [path,'.cache/nara-neural/selector-candidate.json']){
  const r=spawnSync(process.execPath,['--experimental-strip-types','scripts/nara-selector-train.mjs','--regularized','--output='+output],{encoding:'utf8'});
  assert.notEqual(r.status,0);assert.match(r.stderr,/SELECTOR_CANNOT_OVERWRITE/);
 }
 assert.equal(await readFile(path,'utf8'),before);
});
