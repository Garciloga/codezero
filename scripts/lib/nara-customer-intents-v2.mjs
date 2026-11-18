/**
 * Offline character n-gram intent classifier. NOT an answer model, not runtime.
 * TF-IDF (sublinear term frequency, L2 norm) + multinomial Naive Bayes.
 * No external package, pretrained weights, network, user/tenant data or writes.
 */
import {createHash} from 'node:crypto';
export const CONFIG=Object.freeze({minNgram:3,maxNgram:5,minDocFrequency:2,alpha:0.2});

const normalize=text=>String(text).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
export function characterFeatures(text){
 const words=normalize(text).match(/[a-z0-9]+/g)??[];
 const features=[];
 for(const word of words){
  const padded=' '+word+' ';
  for(let n=CONFIG.minNgram;n<=CONFIG.maxNgram;n++)
   for(let i=0;i+n<=padded.length;i++)features.push(padded.slice(i,i+n));
 }
 return features;
}
const countFeatures=text=>{
 const counts=Object.create(null);
 for(const feature of characterFeatures(text))counts[feature]=(counts[feature]??0)+1;
 return counts;
};
function weightedFeatures(question,vocabulary){
 const raw=countFeatures(question),features=[];
 let norm=0;
 for(const [feature,count] of Object.entries(raw)){
  const entry=vocabulary[feature];
  if(!entry)continue;
  const [index,idf]=entry,weight=(1+Math.log(count))*idf;
  features.push([index,weight]);norm+=weight*weight;
 }
 norm=Math.sqrt(norm)||1;
 return {features:features.map(([index,weight])=>[index,weight/norm]),
  vocabularyCoverage:Object.keys(raw).length?features.length/Object.keys(raw).length:0};
}
export function trainCharacterTopics(rows,categories){
 if(!Array.isArray(rows)||!Array.isArray(categories)||!rows.length)throw Error('EMPTY_TRAINING_SET');
 const ids=new Set(categories.map(c=>c.id));
 const docFreq=Object.create(null);
 for(const row of rows){
  if(!ids.has(row.categoryId))throw Error('UNKNOWN_TOPIC');
  for(const key of new Set(characterFeatures(row.question)))docFreq[key]=(docFreq[key]??0)+1;
 }
 const vocabulary=Object.create(null);
 let cursor=0;
 for(const [token,freq] of Object.entries(docFreq).sort((a,b)=>a[0].localeCompare(b[0],'en'))){
  if(freq>=CONFIG.minDocFrequency)
   vocabulary[token]=[cursor++,1+Math.log((1+rows.length)/(1+freq))];
 }
 if(!cursor)throw Error('EMPTY_VOCABULARY');
 const groups=categories.map(c=>({id:c.id,documents:0,totalWeight:0,weights:Object.create(null)}));
 const map=new Map(groups.map(g=>[g.id,g]));
 for(const row of rows){
  const group=map.get(row.categoryId);
  group.documents++;
  const vector=weightedFeatures(row.question,vocabulary);
  for(const [index,weight] of vector.features){
   group.totalWeight+=weight;
   group.weights[index]=(group.weights[index]??0)+weight;
  }
 }
 return {vocabulary,featureCount:cursor,trainingCount:rows.length,groups,
  alpha:CONFIG.alpha,featureExtraction:'char_wb_3_to_5_tfidf_l2'};
}
export function classifyCharacterTopic(question,model){
 if(!model?.groups?.length||!model?.vocabulary)throw Error('INVALID_TOPIC_MODEL');
 const vector=weightedFeatures(question,model.vocabulary);
 const scores=model.groups.map(group=>{
  const denominator=Math.log(group.totalWeight+model.alpha*model.featureCount);
  let score=Math.log(group.documents/model.trainingCount);
  for(const [index,weight] of vector.features)
   score+=weight*(Math.log((group.weights[index]??0)+model.alpha)-denominator);
  return {categoryId:group.id,score};
 }).sort((a,b)=>b.score-a.score||a.categoryId-b.categoryId);
 return {categoryId:scores[0].categoryId,
  runnerUp:scores[1]?.categoryId??null,margin:scores.length>1?scores[0].score-scores[1].score:null,
  vocabularyCoverage:vector.vocabularyCoverage,
  caution:'Not a factual answer, verified intent or calibrated confidence'};
}
export function buildCharacterCandidate(bank){
 if(bank?.cases?.length!==1000||bank?.categories?.length!==50)
  throw Error('CUSTOMER_QUESTION_BANK_INCOMPLETE');
 const train=bank.cases.filter(q=>(q.id-1)%20<16);
 const holdout=bank.cases.filter(q=>(q.id-1)%20>=16);
 const reference=trainCharacterTopics(train,bank.categories);
 const correct=holdout.filter(q=>classifyCharacterTopic(q.question,reference).categoryId===q.categoryId).length;
 return {
  id:'nara-customer-intents-character-v2',
  task:'topic_classification_only',algorithm:'char_wb_tfidf_multinomial_naive_bayes',
  source:'docs/nara/customer-questions-1000.json',
  sourceSha256:createHash('sha256').update(JSON.stringify(bank.cases)).digest('hex'),
  validation:{training:train.length,heldOut:holdout.length,correct,
   accuracy:Number((correct/holdout.length).toFixed(4)),method:'last_four_per_category'},
  model:trainCharacterTopics(bank.cases,bank.categories),
  restrictions:{factualAnswers:false,trainingPairsVerified:false,autoPublish:false,
   productionApproved:false,neuralReranker:false}
 };
}
