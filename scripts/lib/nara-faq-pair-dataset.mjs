import {usageGuides} from '../../lib/public-usage-guides.ts';
import {normalizeText} from '../../lib/nara/site-brain.mjs';
import {allowedNeuralPage} from '../../lib/nara/neural-features.mjs';
import {prepareFaqPairRecords,prepareFaqPairQuestion,faqPairFeatures} from '../../lib/nara/faq-pair-features.mjs';
import {publicNeuralCorpus,hash} from './nara-neural-dataset.mjs';
export function makeFaqPairDataset({encodePair=faqPairFeatures,queryVariants=()=>[],onPair=null}={}){
 if(typeof encodePair!=='function')throw Error('INVALID_FAQ_PAIR_ENCODER');
 if(typeof queryVariants!=='function')throw Error('INVALID_FAQ_QUERY_VARIANTS');
 if(onPair!==null&&typeof onPair!=='function')throw Error('INVALID_FAQ_PAIR_OBSERVER');
 const corpus=publicNeuralCorpus();if(!corpus.pages.every(allowedNeuralPage))throw Error('UNSAFE_FAQ_PAIR_CORPUS');
 const records=usageGuides.flatMap(g=>g.faqs.map((f,faqIndex)=>({url:'https://garciloga.com/guias/'+g.slug,title:g.title,question:f.q,answer:f.a,faqIndex})));
 const prepared=prepareFaqPairRecords(records),samples=[];
 for(let target=0;target<records.length;target++){
  const f=records[target],group=hash(normalizeText(f.question)),heldout=parseInt(group.slice(0,8),16)%5===0;
  const extra=queryVariants(f.question);
  if(!Array.isArray(extra)||extra.length>8||extra.some(q=>typeof q!=='string'||q.length>800))throw Error('INVALID_FAQ_QUERY_VARIANTS');
  const variants=[f.question,normalizeText(f.question).replace(/^(como|donde|que|puedo) /,''),f.answer.slice(0,280),
   ...f.answer.split(/(?<=[.!?])\s+/).filter(s=>s.length>=35&&s.length<=280),...extra];
  for(const text of new Set(variants))samples.push({text,target,group,heldout});
 }
 const trainTexts=new Set(samples.filter(s=>!s.heldout).map(s=>normalizeText(s.text)));
 const selected=samples.filter(s=>!s.heldout||!trainTexts.has(normalizeText(s.text))),train=[],validation=[];
 for(const sample of selected){
  const q=prepareFaqPairQuestion(sample.text),pairs=prepared.map((f,i)=>({i,features:faqPairFeatures(q,f)}));
  const positive=pairs[sample.target];
  const negatives=pairs.filter(p=>p.i!==sample.target).sort((a,b)=>{
   const rough=p=>p.features[0]+p.features[1]+p.features[2]+p.features[6];
   return rough(b)-rough(a)||a.i-b.i;
  }).slice(0,3);
  const target=sample.heldout?validation:train;
  for(const negative of negatives)for(const [row,label] of [[positive,1],[negative,0]]){
   // Keep the original negatives and labels; only representation may differ.
   const features=encodePair(q,prepared[row.i],sample.text);
   if(!Array.isArray(features)||!features.length||features.some(v=>!Number.isFinite(v)||v<0||v>1))throw Error('INVALID_FAQ_PAIR_FEATURES');
   const entry={vector:{values:features.map((v,i)=>[i,v]).filter(([,v])=>v!==0)},label,group:sample.group};
   target.push(entry);
   if(onPair)onPair(Object.freeze({partition:sample.heldout?'validation':'train',queryText:sample.text,
    queryHash:hash(normalizeText(sample.text)),targetIndex:sample.target,candidateIndex:row.i,
    label,group:sample.group,featureHash:hash(entry.vector.values)}));
  }
 }
 return {...corpus,records,train,validation,trainQueryHashes:[...trainTexts].map(hash).sort(),
  validationQueryHashes:[...new Set(selected.filter(s=>s.heldout).map(s=>normalizeText(s.text)))].map(hash).sort(),
  trainGroups:[...new Set(selected.filter(s=>!s.heldout).map(s=>s.group))].sort(),
  validationGroups:[...new Set(selected.filter(s=>s.heldout).map(s=>s.group))].sort()};
}
