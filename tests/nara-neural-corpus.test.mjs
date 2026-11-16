import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import artifact from '../lib/nara/models/ranker-v1.json' with {type:'json'};
import {publicNeuralCorpus,hash} from '../scripts/lib/nara-neural-dataset.mjs';
import {runNeuralRetrieval} from '../lib/nara/neural-runtime.mjs';
import {normalizeText} from '../lib/nara/site-brain.mjs';
import {usageGuides} from '../lib/public-usage-guides.ts';
const {pages,corpusHash}=publicNeuralCorpus();
const cases=JSON.parse(await readFile(new URL('../docs/nara/usage-guide-questions.json',import.meta.url),'utf8'));

test('trained artifact matches reviewed corpus, records learning and remains unapproved for production',()=>{
  assert.equal(artifact.provenance.corpusHash,corpusHash,'Guides changed: retrain, evaluate and review a candidate; never silently replace weights.');
  assert.equal(artifact.weightsHash,hash(artifact.model.weights));
  assert.equal(artifact.metrics.steps,Math.ceil(artifact.metrics.trainingBefore.pairs/ artifact.provenance.config.batchSize)*artifact.provenance.config.epochs);
  assert.ok(artifact.metrics.validationAfter.loss<artifact.metrics.validationBefore.loss);
  assert.equal(artifact.restrictions.privateData,false);
  assert.equal(artifact.restrictions.autoPublish,false);
  assert.equal(artifact.restrictions.productionApproved,false);
});
test('trained guarded model preserves expected citations for the full public regression corpus',()=>{
  const faqs=new Set(usageGuides.flatMap(g=>g.faqs.map(f=>normalizeText(f.q))));
  const training=new Set(artifact.provenance.trainQueryHashes);
  const heldout=cases.cases.filter(c=>!faqs.has(normalizeText(c.question))&&!training.has(hash(normalizeText(c.question))));
  assert.ok(heldout.length>=20,'Need nonliteral questions never used to train the network.');
  for(const c of cases.cases){
    const reply=runNeuralRetrieval(pages,c.question).answer;
    assert.equal(reply.status,'grounded_excerpt',c.question);
    assert.ok([c.guide,...(c.alsoAccept??[])].some(slug=>reply.sources[0].url==='https://garciloga.com/guias/'+slug),c.question);
    assert.equal(reply.generative,false);
  }
  for(const question of cases.mustAbstain)assert.equal(runNeuralRetrieval(pages,question).answer.status,'insufficient_evidence',question);
});
