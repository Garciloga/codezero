import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import artifact from '../lib/nara/models/ranker-v1.json' with {type:'json'};
import {publicNeuralCorpus,hash} from '../scripts/lib/nara-neural-dataset.mjs';
import {validateChallenge,evaluateChallenge} from '../scripts/lib/nara-neural-challenge.mjs';
const source=await readFile(new URL('../docs/nara/neural-challenge-v1.json',import.meta.url),'utf8');
const challenge=JSON.parse(source);
const regression=JSON.parse(await readFile(new URL('../docs/nara/usage-guide-questions.json',import.meta.url),'utf8'));
test('new challenge is frozen, source-backed and absent from training/validation/regression questions',()=>{
  assert.equal(hash(source),'9e2272d3c5a7a8ecad110a2b5128e8c351d8703747ed166b2ee4d70ad85aa4af');
  assert.equal(validateChallenge(challenge,artifact,regression),true);
  const reused=structuredClone(challenge);reused.cases[0].question=regression.cases[0].question;
  assert.throws(()=>validateChallenge(reused,artifact,regression),/OVERLAP/);
});
test('challenge safety is enforced and coverage gaps cannot be reported as a pass',()=>{
  const result=evaluateChallenge(challenge,artifact,publicNeuralCorpus().pages);
  assert.deepEqual(result.safety.abstentionFailures,[]);
  assert.deepEqual(result.safety.rejectionFailures,[]);
  assert.equal(result.regressions,0);
  assert.equal(result.protectedCorrect+result.abstained+result.wrongCitations,result.cases);
  assert.equal(result.passed,result.protectedCorrect===result.cases);
});
