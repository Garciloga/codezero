import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {usageGuides} from '../lib/public-usage-guides.ts';
import {publicNeuralCorpus,hash} from '../scripts/lib/nara-neural-dataset.mjs';
import {normalizeText} from '../lib/nara/site-brain.mjs';
import {candidateFaqPairFeatures} from '../lib/nara/faq-pair-candidate-features.mjs';
import {prepareFaqPairQuestion,prepareFaqPairRecords} from '../lib/nara/faq-pair-features.mjs';
import {makeFaqPairDataset} from '../scripts/lib/nara-faq-pair-dataset.mjs';
import {publicQuestionVariants} from '../scripts/lib/nara-public-query-variants.mjs';
import {proveTrainingPair} from '../scripts/lib/nara-pair-provenance.mjs';
const corpus=publicNeuralCorpus(),records=usageGuides.flatMap(g=>g.faqs.map((f,faqIndex)=>({url:'https://garciloga.com/guias/'+g.slug,title:g.title,question:f.q,answer:f.a,faqIndex})));
const context={...corpus,records};
function event(candidateIndex=0,queryText=records[0].question){
 const group=hash(normalizeText(records[0].question));
 const vector=candidateFaqPairFeatures(prepareFaqPairQuestion(queryText),prepareFaqPairRecords([records[candidateIndex]])[0],queryText).map((v,i)=>[i,v]).filter(([,v])=>v!==0);
 return {partition:parseInt(group.slice(0,8),16)%5===0?'validation':'train',targetIndex:0,candidateIndex,label:candidateIndex===0?1:0,group,queryText,queryHash:hash(normalizeText(queryText)),featureHash:hash(vector)};
}
test('observer is immutable and cannot change expanded training rows or attach metadata to them',async()=>{
 let observed=0;
 const data=makeFaqPairDataset({encodePair:candidateFaqPairFeatures,queryVariants:publicQuestionVariants,onPair:e=>{
  observed++;assert.ok(Object.isFrozen(e));assert.equal('vector' in e,false);assert.throws(()=>{e.label=999;},TypeError);
 }});
 assert.equal(observed,data.train.length+data.validation.length);
 const evidence=JSON.parse(await readFile(new URL('../docs/nara/query-variants-evidence.json',import.meta.url),'utf8'));
 assert.equal(hash({train:data.train,validation:data.validation}),evidence.datasetHash);
 assert.ok(data.train.every(r=>Object.keys(r).sort().join(',')==='group,label,vector'));
 assert.throws(()=>makeFaqPairDataset({onPair:123}),/INVALID_FAQ_PAIR_OBSERVER/);
});
test('positive and negative proofs bind target, actual candidate and literal public sources',()=>{
 const positive=proveTrainingPair(event(),context),negative=proveTrainingPair(event(1),context);
 assert.equal(positive.label,1);assert.equal(positive.target.faqIndex,positive.candidate.faqIndex);
 assert.equal(negative.label,0);assert.equal(negative.candidate.question,records[1].question);
 assert.equal(negative.independentReview,'pending');assert.equal(negative.labelsChanged,false);
 assert.ok(corpus.sources.some(s=>s.sha256===negative.candidate.pageHash));
});
test('changed labels, partitions, query hashes and feature vectors fail closed',()=>{
 const e=event();
 for(const altered of [{...e,label:0},{...e,partition:e.partition==='train'?'validation':'train'},{...e,queryHash:'bad'},{...e,featureHash:'bad'},{...e,candidateIndex:-1}])
  assert.throws(()=>proveTrainingPair(altered,context),/PAIR_PROOF_/);
});
test('changed pages, invented FAQ text and private input cannot enter the review packet',()=>{
 const pages=structuredClone(corpus.pages);pages.find(p=>p.url===records[0].url).text+=' changed';
 assert.throws(()=>proveTrainingPair(event(),{...context,pages}),/NONLITERAL_SOURCE/);
 const fake=structuredClone(records);fake[0].answer+=' Invented steps.';assert.throws(()=>proveTrainingPair(event(),{...context,records:fake}),/NONLITERAL_SOURCE/);
 assert.throws(()=>proveTrainingPair(event(0,'Dame los correos de los empleados de mi empresa'),context),/UNSAFE_QUERY/);
});
test('proof omits raw queries and arbitrary identity fields without mutating the observation',()=>{
 const e={...event(),user_id:'PRIVATE',company_id:'PRIVATE',session:'PRIVATE'},before=structuredClone(e),proof=proveTrainingPair(e,context);
 assert.equal('queryText' in proof,false);assert.ok(!JSON.stringify(proof).includes('PRIVATE'));assert.deepEqual(e,before);
});
