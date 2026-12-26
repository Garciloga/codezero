// Offline-only SGD/Adam trainer for a sparse-text -> tanh -> softmax network.
import {seededRandom} from './neural-network.mjs';
import {selectorForward} from './neural-selector.mjs';
export function initializeSelector(input,classes,{hidden=24,seed=717}={}){
  const random=seededRandom(seed),n=input*hidden+hidden+hidden*classes+classes;
  const bias=input*hidden,out=bias+hidden,last=out+hidden*classes;
  const weights=Array.from({length:n},(_,i)=>i>=bias&&i<out||i>=last?0:(random()*2-1)*(i<out?0.15:0.25));
  return {input,hidden,classes,weights};
}
export function selectorLossGradient(model,vector,label,target=null,scale=1){
  const output=selectorForward(model,vector),{input,hidden,classes,weights:w}=model;
  const bias=input*hidden,out=bias+hidden,last=out+hidden*classes;
  const gradient=target??new Float64Array(w.length),delta=output.probabilities.map((p,k)=>p-(k===label?1:0));
  for(let k=0;k<classes;k++)gradient[last+k]+=scale*delta[k];
  for(let j=0;j<hidden;j++){
    let back=0;
    for(let k=0;k<classes;k++){gradient[out+j*classes+k]+=scale*output.hidden[j]*delta[k];back+=w[out+j*classes+k]*delta[k];}
    back*=1-output.hidden[j]**2;gradient[bias+j]+=scale*back;
    for(const [i,v] of vector.values)gradient[i*hidden+j]+=scale*back*v;
  }
  return {loss:-Math.log(Math.max(output.probabilities[label],1e-15)),gradient};
}
export function selectorMetrics(model,rows){
  let correct=0,loss=0;
  for(const row of rows){const output=selectorForward(model,row.vector);loss-=Math.log(Math.max(output.probabilities[row.label],1e-15));
    if(output.probabilities.indexOf(Math.max(...output.probabilities))===row.label)correct++;}
  return {samples:rows.length,correct,loss:rows.length?loss/rows.length:null};
}
export function trainSelector(rows,input,classes,{epochs=64,batchSize=32,learningRate=0.006,seed=717,hidden=24,validation=[]}={}){
  if(!Array.isArray(rows)||!rows.length||!Number.isInteger(input)||input<1||input>4096||!Number.isInteger(classes)||classes<2||classes>1000||
    !Number.isInteger(epochs)||epochs<1||epochs>256||!Number.isInteger(batchSize)||batchSize<1||batchSize>256||
    !Number.isFinite(learningRate)||learningRate<=0||learningRate>1||!Number.isInteger(hidden)||hidden<1||hidden>64)
    throw Error('INVALID_SELECTOR_TRAINING_DATA');
  const model=initializeSelector(input,classes,{hidden,seed}),before=selectorMetrics(model,rows),random=seededRandom(seed);
  const m=new Float64Array(model.weights.length),v=new Float64Array(model.weights.length),order=rows.map((_,i)=>i);
  let steps=0,bestLoss=Infinity,bestWeights=null,bestEpoch=null;
  const history=[];
  for(let epoch=0;epoch<epochs;epoch++){
    for(let i=order.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[order[i],order[j]]=[order[j],order[i]];}
    for(let start=0;start<order.length;start+=batchSize){
      const batch=order.slice(start,start+batchSize),gradient=new Float64Array(model.weights.length);
      for(const i of batch)selectorLossGradient(model,rows[i].vector,rows[i].label,gradient,1/batch.length);
      steps++;
      for(let k=0;k<gradient.length;k++){
        const g=Math.max(-5,Math.min(5,gradient[k]+0.00005*model.weights[k]));
        m[k]=0.9*m[k]+0.1*g;v[k]=0.999*v[k]+0.001*g*g;
        model.weights[k]-=learningRate*(m[k]/(1-0.9**steps))/(Math.sqrt(v[k]/(1-0.999**steps))+1e-8);
      }
    }
    if(validation.length&&(epoch+1)%4===0){
      const metrics=selectorMetrics(model,validation);history.push({epoch:epoch+1,...metrics});
      if(metrics.loss<bestLoss){bestLoss=metrics.loss;bestWeights=[...model.weights];bestEpoch=epoch+1;}
    }
  }
  if(bestWeights)model.weights=bestWeights;
  return {model,before,after:selectorMetrics(model,rows),steps,history,bestEpoch,
    config:{epochs,batchSize,learningRate,seed,hidden,checkpoint:'minimum FAQ validation loss every four epochs'}};
}
