import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {buildCandidate,predict} from '../scripts/nara-customer-intents-train.mjs';

const reviewed=JSON.parse(readFileSync(new URL('../docs/nara/experiments/customer-intents-candidate-v1.json',import.meta.url),'utf8'));

test('Nara topic classifier was trained on the complete question bank with a held-out split',()=>{
 const candidate=buildCandidate();
 assert.equal(candidate.trainingQuestions,1000);
 assert.deepEqual(candidate.validation,{training:800,heldOut:200,correct:57,accuracy:0.285,method:'last_four_per_category'});
 assert.equal(candidate.classes.length,50);
 assert.equal(candidate.sourceSha256,reviewed.sourceSha256);
 assert.equal(candidate.model.vocabularySize,reviewed.model.vocabularySize);
 assert.deepEqual(candidate.validation,reviewed.validation);
 assert.ok(candidate.model.groups.every(c=>c.tokenCount>0));
});

test('candidate is restricted: never a source of factual answers or an automatic runtime model',()=>{
 assert.equal(reviewed.task,'topic_classification_only');
 assert.equal(reviewed.restrictions.productionApproved,false);
 assert.equal(reviewed.restrictions.factualAnswers,false);
 assert.equal(reviewed.restrictions.trainingPairsVerified,false);
 assert.equal(reviewed.restrictions.autoPublish,false);
 assert.equal(reviewed.model.groups.length,50);
 assert.ok(predict('¿Cómo pido mis vacaciones?',reviewed.model)>=1);
 assert.ok(predict('¿Cómo pido mis vacaciones?',reviewed.model)<=50);
});
