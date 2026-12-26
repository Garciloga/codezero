// Offline only. True backpropagation through tanh and pairwise logistic loss.
import {forward,HIDDEN,INPUTS,PARAMETERS,sigmoid,seededRandom,initializeNetwork} from './neural-network.mjs';
export function pairLossGradient(model,positive,negative){
  const pos=forward(model,positive),neg=forward(model,negative),diff=pos.score-neg.score;
  const loss=Math.max(-diff,0)+Math.log1p(Math.exp(-Math.abs(diff)));
  const delta=sigmoid(diff)-1,gradient=Array(PARAMETERS).fill(0),out=INPUTS*HIDDEN+HIDDEN;
  for(let h=0;h<HIDDEN;h++){
    gradient[out+h]=delta*(pos.hidden[h]-neg.hidden[h]);
    const dp=delta*model.weights[out+h]*(1-pos.hidden[h]**2);
    const dn=-delta*model.weights[out+h]*(1-neg.hidden[h]**2);
    gradient[INPUTS*HIDDEN+h]=dp+dn;
    for(let f=0;f<INPUTS;f++)gradient[h*INPUTS+f]=dp*positive[f]+dn*negative[f];
  }
  return {loss,gradient};
}
export function pairMetrics(model,pairs){
  let loss=0,correct=0;
  for(const p of pairs){const delta=forward(model,p.positive).score-forward(model,p.negative).score;
    loss+=Math.max(-delta,0)+Math.log1p(Math.exp(-Math.abs(delta)));if(delta>0)correct++;}
  return {pairs:pairs.length,loss:pairs.length?loss/pairs.length:null,correct,accuracy:pairs.length?correct/pairs.length:null};
}
export function trainNetwork(pairs,{seed=717,epochs=80,learningRate=0.004,batchSize=32}={}){
  if(!pairs.length||!Number.isInteger(epochs)||epochs<1||epochs>500)throw Error('INVALID_NARA_TRAINING_DATA');
  const model=initializeNetwork(seed),before=pairMetrics(model,pairs),random=seededRandom(seed);
  const m=Array(PARAMETERS).fill(0),v=Array(PARAMETERS).fill(0),order=pairs.map((_,i)=>i);
  let step=0;
  for(let epoch=0;epoch<epochs;epoch++){
    for(let i=order.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[order[i],order[j]]=[order[j],order[i]];}
    for(let start=0;start<order.length;start+=batchSize){
      const batch=order.slice(start,start+batchSize),gradient=Array(PARAMETERS).fill(0);
      for(const i of batch){const result=pairLossGradient(model,pairs[i].positive,pairs[i].negative);
        for(let k=0;k<PARAMETERS;k++)gradient[k]+=result.gradient[k]/batch.length;}
      step++;
      for(let k=0;k<PARAMETERS;k++){
        const g=Math.max(-5,Math.min(5,gradient[k]+0.0001*model.weights[k]));
        m[k]=0.9*m[k]+0.1*g;v[k]=0.999*v[k]+0.001*g*g;
        model.weights[k]-=learningRate*(m[k]/(1-0.9**step))/(Math.sqrt(v[k]/(1-0.999**step))+1e-8);
      }
    }
  }
  return {model,before,after:pairMetrics(model,pairs),steps:step,config:{seed,epochs,learningRate,batchSize}};
}
