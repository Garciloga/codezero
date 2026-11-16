// Garciloga-owned MLP: learned nonlinear hidden units, no pretrained weights.
export const FEATURE_VERSION='nara-pair-features-v1';
export const INPUTS=12;
export const HIDDEN=16;
export const PARAMETERS=INPUTS*HIDDEN+HIDDEN+HIDDEN;
export function seededRandom(seed=717){
  let state=seed>>>0;
  return ()=>{state^=state<<13;state^=state>>>17;state^=state<<5;return (state>>>0)/4294967296;};
}
export function initializeNetwork(seed=717){
  const random=seededRandom(seed);
  return {featureVersion:FEATURE_VERSION,inputs:INPUTS,hidden:HIDDEN,
    weights:Array.from({length:PARAMETERS},(_,i)=>i>=INPUTS*HIDDEN&&i<INPUTS*HIDDEN+HIDDEN?0:(random()*2-1)*0.25)};
}
export function validNetwork(model){
  return model?.featureVersion===FEATURE_VERSION&&model.inputs===INPUTS&&model.hidden===HIDDEN&&
    Array.isArray(model.weights)&&model.weights.length===PARAMETERS&&Array.from(model.weights).every(w=>Number.isFinite(w)&&Math.abs(w)<=100);
}
export function forward(model,features){
  if(!validNetwork(model)||features.length!==INPUTS||!features.every(x=>Number.isFinite(x)&&x>=0&&x<=1))
    throw Error('INVALID_NARA_NEURAL_INPUT');
  const w=model.weights,hidden=[];
  for(let h=0;h<HIDDEN;h++){
    let value=w[INPUTS*HIDDEN+h];
    for(let f=0;f<INPUTS;f++)value+=w[h*INPUTS+f]*features[f];
    hidden.push(Math.tanh(value));
  }
  const score=hidden.reduce((sum,value,h)=>sum+value*w[INPUTS*HIDDEN+HIDDEN+h],0);
  return {score,hidden};
}
export const sigmoid=x=>x>=0?1/(1+Math.exp(-x)):Math.exp(x)/(1+Math.exp(x));
