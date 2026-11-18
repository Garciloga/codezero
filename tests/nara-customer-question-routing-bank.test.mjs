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
 // Curated FAQ recovery routes have source text in currently indexed guides.
 // Adding a route requires updating this explicit baseline after independent QA.
 assert.deepEqual(routed,[
  {id:43,categoryId:3,ruleId:'forgot-password-account-recovery'},
  {id:44,categoryId:3,ruleId:'expired-password-reset-link'},
  {id:61,categoryId:4,ruleId:'find-personal-profile'},
  // Block 23: bank question is the exact authored FAQ text; without the route the
  // excerpt came from a different FAQ of the same guide (wrong_or_incomplete_excerpt).
  {id:224,categoryId:12,ruleId:'fixed-term-employment-contract'},
  {id:241,categoryId:13,ruleId:'where-upload-personal-work-documents'},
  {id:292,categoryId:15,ruleId:'who-approves-attendance-correction'},
  {id:381,categoryId:20,ruleId:'how-request-overtime-authorisation'},
  {id:385,categoryId:20,ruleId:'who-approves-or-rejects-overtime'},
  {id:511,categoryId:26,ruleId:'time-off-policy-with-or-without-accrual-balance'},
  {id:941,categoryId:48,ruleId:'upgrade-free-organization-to-paid-plan'}
 ]);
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
