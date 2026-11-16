// Exact representation audit. No model execution, label changes or training.
import {hash} from './nara-neural-dataset.mjs';

function indexSamples(samples,dimensions){
 if(!Array.isArray(samples))throw Error('FEATURE_AUDIT_INVALID_SAMPLES');
 const index=new Map();
 for(const sample of samples){
  if(![0,1].includes(sample?.label)||!Array.isArray(sample?.vector?.values))throw Error('FEATURE_AUDIT_INVALID_SAMPLE');
  const seen=new Set(),values=[];
  for(const pair of sample.vector.values){
   if(!Array.isArray(pair)||pair.length!==2)throw Error('FEATURE_AUDIT_INVALID_VECTOR');
   const [i,v]=pair;
   if(!Number.isInteger(i)||i<0||i>=dimensions||seen.has(i)||!Number.isFinite(v)||v<0||v>1)throw Error('FEATURE_AUDIT_INVALID_VECTOR');
   seen.add(i);if(v!==0)values.push([i,v]);
  }
  values.sort((a,b)=>a[0]-b[0]);
  const key=JSON.stringify(values),entry=index.get(key)??{featureHash:hash(values),labels:[0,0]};
  entry.labels[sample.label]++;index.set(key,entry);
 }
 return index;
}
function summarize(index,samples){
 const contradictions=[...index.values()].filter(e=>e.labels.every(n=>n>0));
 const unavoidableErrors=contradictions.reduce((n,e)=>n+Math.min(...e.labels),0);
 return {samples,uniqueVectors:index.size,contradictoryVectors:contradictions.length,
  minimumErrorsFromRepresentation:unavoidableErrors,
  maximumCorrectFromRepresentation:samples-unavoidableErrors,
  exactInputAccuracyCeiling:samples?(samples-unavoidableErrors)/samples:null,
  // Hashes bind counts without exporting text, labels for individual queries or identities.
  contradictions:contradictions.map(e=>({...e,minimumErrors:Math.min(...e.labels)})).sort((a,b)=>a.featureHash.localeCompare(b.featureHash))};
}
export function auditFeatureRepresentation({train,validation,dimensions}){
 if(!Number.isInteger(dimensions)||dimensions<1||dimensions>1024)throw Error('FEATURE_AUDIT_INVALID_DIMENSIONS');
 const a=indexSamples(train,dimensions),b=indexSamples(validation,dimensions);
 const shared=[...b.entries()].filter(([key])=>a.has(key));
 return {version:'nara-exact-feature-audit-v1',dimensions,
  train:summarize(a,train.length),validation:summarize(b,validation.length),
  crossPartition:{sharedUniqueVectors:shared.length,
   validationSamplesWithTrainingVector:shared.reduce((n,[,e])=>n+e.labels[0]+e.labels[1],0),
   sharedVectorsWithDifferentMajority:shared.filter(([key,e])=>{
    const t=a.get(key).labels,v=e.labels;
    return (t[1]-t[0])*(v[1]-v[0])<0;
   }).length},
  modelEvaluated:false,independentEvaluation:false,trainingPerformed:false,labelsModified:false,
  limitation:'Exact vector equality only. Shared features do not prove shared questions or training leakage. Accuracy ceilings describe these labeled samples for a deterministic classifier with only these inputs, not real-world answer accuracy.'};
}
