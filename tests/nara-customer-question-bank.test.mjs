import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const bank=JSON.parse(readFileSync(new URL('../docs/nara/customer-questions-1000.json',import.meta.url),'utf8'));
const canonical=q=>q.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^\p{L}\d]+/gu,' ').trim();

test('Nara customer bank contains all 1,000 unique questions and 50 categories',()=>{
 assert.equal(bank.schemaVersion,1);
 assert.equal(bank.cases.length,1000);
 assert.equal(bank.categories.length,50);
 assert.equal(new Set(bank.cases.map(c=>canonical(c.question))).size,1000);
 for(let i=0;i<bank.cases.length;i++){
  const c=bank.cases[i];
  assert.equal(c.id,i+1);
  assert.equal(c.categoryId,Math.floor(i/20)+1);
  assert.match(c.question,/^¿.+\?$/u);
  assert.ok(c.question.length<=280);
 }
 for(let i=0;i<50;i++){
  const category=bank.categories[i];
  assert.equal(category.id,i+1);
  assert.equal(category.questions,20);
  assert.ok(category.name.length>0);
  assert.ok(category.audience.length>0);
  assert.equal(bank.cases.filter(c=>c.categoryId===category.id).length,20);
 }
});

test('unverified customer questions never masquerade as Nara public factual evidence',()=>{
 assert.equal(bank.purpose,'offline_evaluation_and_human_labeling');
 assert.equal(bank.answerPolicy,'question_only_unverified_no_factual_answers');
 assert.ok(bank.cases.every(c=>Object.keys(c).sort().join(',')==='categoryId,id,question'));
 assert.ok(bank.categories.every(c=>Object.keys(c).sort().join(',')==='audience,id,name,questions'));
});
