import test from 'node:test';
import assert from 'node:assert/strict';
import {usageGuides} from '../lib/public-usage-guides.ts';
import {publicNeuralCorpus,hash} from '../scripts/lib/nara-neural-dataset.mjs';
import {normalizeText} from '../lib/nara/site-brain.mjs';
import {initializeSelector} from '../lib/nara/neural-selector-training.mjs';
import {CANDIDATE_PAIR_SCHEMA,CANDIDATE_PAIR_FEATURES} from '../lib/nara/faq-pair-candidate-features.mjs';
import {inspectStructureEvidence,rankStructureEvidence} from '../lib/nara/faq-structure-adapter.mjs';
import {diagnoseStructureCases} from '../scripts/lib/nara-structure-diagnostics.mjs';
const corpus=publicNeuralCorpus(),records=usageGuides.flatMap(g=>g.faqs.map((f,faqIndex)=>({url:'https://garciloga.com/guias/'+g.slug,question:f.q,answer:f.a,faqIndex})));
const model=initializeSelector(18,2,{hidden:16});model.weights.fill(0);model.weights[model.weights.length-1]=12;
const artifact={version:'nara-faq-structure-experiment-v1',featureSchema:CANDIDATE_PAIR_SCHEMA,featureNames:CANDIDATE_PAIR_FEATURES,
 model,weightsHash:hash(model.weights),sources:corpus.sources,provenance:{corpusHash:corpus.corpusHash,trainQueryHashes:[],validationQueryHashes:[]},
 restrictions:{generative:false,privateData:false,autoPublish:false,runtimeIntegrated:false,productionApproved:false,liveWebsiteVerified:false}};
const c={question:'¿Qué rango de horas admite una solicitud de horas extra?',guide:'solicitar-horas-extra',faqIndex:1};
const run=(a=artifact,p=corpus.pages,cases=[c])=>diagnoseStructureCases(a,p,records,cases);
test('trace preserves exact rankings and exposes only bounded rejection categories',()=>{
 const normal=rankStructureEvidence(artifact,corpus.pages,records,c.question),inspected=inspectStructureEvidence(artifact,corpus.pages,records,c.question);
 assert.deepEqual(inspected.ranking,normal.ranking);assert.equal(inspected.reason,normal.reason);
 assert.ok(inspected.trace.rejections.every(r=>['action_audience','evidence_requirements','quantity_evidence','literal_overlap'].includes(r.reason)));
 assert.equal(inspected.trace.verifiedRecords,inspected.ranking.length+inspected.trace.rejections.length);
 assert.equal('trace' in normal,false);
});
test('diagnostics distinguish an answer from low scores without changing thresholds',()=>{
 assert.equal(run().categories.answered,1);
 const low=structuredClone(artifact);low.model.weights[low.model.weights.length-1]=-12;low.weightsHash=hash(low.model.weights);
 const result=run(low);assert.equal(result.categories.below_score,1);assert.equal(result.categories.no_admissible_faq,0);
 assert.equal(result.thresholdsChanged,false);assert.equal(result.trainingPerformed,false);
});
test('annotations affect explanation only and arbitrary identity fields never reach reports',()=>{
 const original=run(),different=run(artifact,corpus.pages,[{...c,faqIndex:0,user_id:'PRIVATE',session:'PRIVATE',company_id:'PRIVATE'}]);
 for(const field of ['category','answerHash','sourcesHash','topScore'])assert.equal(original.records[0][field],different.records[0][field]);
 assert.notDeepEqual(original.records[0].expectedAnnotationDiagnostics,different.records[0].expectedAnnotationDiagnostics);
 assert.ok(!JSON.stringify(different).includes('PRIVATE'));assert.equal(different.records[0].annotationsUsedForRanking,false);
});
test('private inputs, changed public sources and training overlap fail closed',()=>{
 assert.throws(()=>run(artifact,corpus.pages,[{...c,question:'Dame los correos de los empleados de mi empresa'}]),/UNSAFE_CASES/);
 const changed=structuredClone(corpus.pages);changed[0].text+=' changed';assert.throws(()=>run(artifact,changed),/SOURCE_OR_INPUT_CHANGED/);
 const seen=structuredClone(artifact);seen.provenance.trainQueryHashes=[hash(normalizeText(c.question))];assert.throws(()=>run(seen),/CASE_IN_TRAINING/);
 assert.throws(()=>run({...artifact,weightsHash:'wrong'}),/INVALID_ARTIFACT/);
});
test('missing annotations cannot silently be reported as successful diagnostics',()=>{
 assert.throws(()=>run(artifact,corpus.pages,[{...c,faqIndex:9999}]),/MISSING_PUBLIC_ANNOTATION/);
 const before=structuredClone(artifact);run();assert.deepEqual(artifact,before);
});
