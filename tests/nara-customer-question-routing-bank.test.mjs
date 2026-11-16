import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {findVerifiedFaqIntent} from '../lib/nara/faq-intent-disambiguation.mjs';

const bank=JSON.parse(readFileSync(
 new URL('../docs/nara/customer-questions-1000.json',import.meta.url),'utf8'));

test('1000-question routing drift requires explicit review, never an accidental route',()=>{
 assert.equal(bank.cases.length,1000);
 const routed=bank.cases.flatMap(item=>{
  const result=findVerifiedFaqIntent([],item.question);
  return result?[{id:item.id,categoryId:item.categoryId,ruleId:result.ruleId}]:[];
 });
 // Only this recovery-related query is unambiguously covered by a routed
 // public guide. This is a conservative frozen baseline, not a coverage target.
 assert.deepEqual(routed,[{
  id:43,categoryId:3,ruleId:'forgot-password-account-recovery'
 }]);
});

test('ambiguous business rules, alerts and Pocket workflows are not generalized',()=>{
 for(const id of [269,402,466]){
  const question=bank.cases[id-1];
  assert.equal(question.id,id);
  assert.equal(findVerifiedFaqIntent([],question.question),null,question.question);
 }
 // Receiving some unrelated source elsewhere would still need review;
 // the intent helper itself must not force a misleading response.
});

test('routing does not authorize Nara to learn unverified answers',()=>{
 assert.equal(bank.answerPolicy,'question_only_unverified_no_factual_answers');
 assert.ok(bank.cases.every(c=>!('answer' in c)&&!('guide' in c)));
});
