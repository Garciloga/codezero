#!/usr/bin/env node
/**
 * Deterministic offline-only topic classifier trained from the 1,000 questions.
 * These are category labels, NOT factual Q/A pairs or proof of a feature.
 * Run: node scripts/nara-customer-intents-train.mjs
 * Outputs ONLY .cache/nara-customer-intents-candidate.json; never touches runtime.
 */
import {readFileSync,mkdirSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';

const bank=JSON.parse(readFileSync(new URL('../docs/nara/customer-questions-1000.json',import.meta.url),'utf8'));
const STOP=new Set('que como donde cuando quien cual cuanto cuantos porque por puedo puede para con los las del una unos unas por desde hasta hacer esta esto estas el es la y mi mis me un de en al a lo se si no tengo dar necesito funciona'.split(' '));
export function tokens(value){
 const words=value.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').match(/[a-z0-9]+/g)?.filter(w=>w.length>2&&!STOP.has(w))??[];
 return words.concat(words.slice(0,-1).map((w,i)=>w+'+'+words[i+1]));
}
export function train(rows,categories){
 const groups=categories.map(c=>({id:c.id,tokenCount:0,counts:{}}));
 const vocab=new Set();
 for(const {question,categoryId} of rows){
  const group=groups[categoryId-1];
  if(!group||group.id!==categoryId)throw Error('INVALID_CATEGORY');
  for(const token of tokens(question)){
   vocab.add(token);group.tokenCount++;
   group.counts[token]=(group.counts[token]??0)+1;
  }
 }
 for(const group of groups)group.counts=Object.fromEntries(Object.entries(group.counts).sort((a,b)=>a[0].localeCompare(b[0],'en')));
 return {vocabularySize:vocab.size,groups};
}
export function predict(question,model){
 const items=tokens(question),v=model.vocabularySize;
 let selected=1,best=-Infinity;
 for(const group of model.groups){
  const denom=group.tokenCount+v;
  const score=items.reduce((score,token)=>score+Math.log(((group.counts[token]??0)+1)/denom),0);
  if(score>best){best=score;selected=group.id;}
 }
 return selected;
}
export function buildCandidate(source=bank){
 if(source.cases.length!==1000||source.categories.length!==50)throw Error('INCOMPLETE_TRAINING_DATA');
 const training=source.cases.filter(q=>(q.id-1)%20<16);
 const validation=source.cases.filter(q=>(q.id-1)%20>=16);
 const holdoutModel=train(training,source.categories);
 const correct=validation.filter(q=>predict(q.question,holdoutModel)===q.categoryId).length;
 return {
  id:'nara-customer-intents-candidate-v1',
  task:'topic_classification_only',algorithm:'multinomial_naive_bayes_unigrams_bigrams',
  source:'docs/nara/customer-questions-1000.json',
  sourceSha256:createHash('sha256').update(JSON.stringify(source.cases)).digest('hex'),
  trainingQuestions:source.cases.length,validation:{training:training.length,heldOut:validation.length,
   correct,accuracy:Number((correct/validation.length).toFixed(4)),method:'last_four_per_category'},
  classes:source.categories.map(c=>({id:c.id,name:c.name})),
  model:train(source.cases,source.categories),
  restrictions:{factualAnswers:false,trainingPairsVerified:false,neuralReranker:false,
   autoPublish:false,productionApproved:false}
 };
}
if(process.argv[1]&&import.meta.url===new URL('file://'+process.argv[1]).href){
 const artifact=buildCandidate();
 mkdirSync(new URL('../.cache/',import.meta.url),{recursive:true});
 writeFileSync(new URL('../.cache/nara-customer-intents-candidate.json',import.meta.url),
  JSON.stringify(artifact,null,2)+'\n',{mode:0o600});
 console.log(JSON.stringify({questions:artifact.trainingQuestions,holdout:artifact.validation,
  productionApproved:false,output:'.cache/nara-customer-intents-candidate.json'},null,2));
}
