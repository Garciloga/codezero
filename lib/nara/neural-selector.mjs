import {semanticSelectorTerms,SEMANTIC_SELECTOR_ENCODING} from './selector-semantics.mjs';
// Experimental, offline-only source classifier. Never imported by brain.ts/routes.
import {normalizeText,siteUrl} from './site-brain.mjs';
import {lexicalTokens} from './site-retrieval-v2.mjs';
import {assessNaraInput} from '../nara-input-safety.mjs';
import {publicOnlyQuestionSafe} from './site-question-scope.mjs';

export const SELECTOR_VERSION='nara-source-selector-v1';
export function selectorTerms(text,encoding=undefined){
  const words=normalizeText(text).split(' ').filter(Boolean);
  return [...(encoding===SEMANTIC_SELECTOR_ENCODING?semanticSelectorTerms(text):[]),...lexicalTokens(text).map(w=>'u:'+w),...words.slice(1).map((w,i)=>'b:'+words[i]+' '+w)];
}
export function buildSelectorVocabulary(texts,limit=2048,{encoding=undefined}={}){
  const df=new Map();
  for(const text of texts)for(const token of new Set(selectorTerms(text,encoding)))df.set(token,(df.get(token)||0)+1);
  const terms=[...df].sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0])).slice(0,limit).map(([term])=>term);
  const idf=terms.map(t=>1+Math.log((texts.length+1)/(df.get(t)+1)));
  return {...(encoding?{encoding}:{}),terms,idf};
}
export function selectorVector(text,vocabulary){
  const lookup=new Map(vocabulary.terms.map((term,i)=>[term,i])),counts=new Map();
  const terms=selectorTerms(text,vocabulary.encoding);
  for(const term of terms){const index=lookup.get(term);if(index!==undefined)counts.set(index,(counts.get(index)||0)+1);}
  const values=[...counts].sort((a,b)=>a[0]-b[0]).map(([i,n])=>[i,(1+Math.log(n))*vocabulary.idf[i]]);
  const norm=Math.sqrt(values.reduce((sum,[,v])=>sum+v*v,0))||1;
  return {values:values.map(([i,v])=>[i,v/norm]),known:counts.size,total:new Set(terms).size,
    knownContent:[...counts.keys()].filter(i=>vocabulary.terms[i].startsWith('u:')).length,
    totalContent:new Set(terms.filter(t=>t.startsWith('u:'))).size};
}
export function selectorForward(model,vector){
  const {input,hidden,classes,weights:w}=model;
  const bias=input*hidden,out=bias+hidden,last=out+hidden*classes;
  const h=Array(hidden).fill(0),logits=Array(classes).fill(0);
  for(let j=0;j<hidden;j++){
    let value=w[bias+j];for(const [i,v] of vector.values)value+=w[i*hidden+j]*v;
    h[j]=Math.tanh(value);
  }
  for(let k=0;k<classes;k++){
    let value=w[last+k];for(let j=0;j<hidden;j++)value+=h[j]*w[out+j*classes+k];
    logits[k]=value;
  }
  const max=Math.max(...logits),exp=logits.map(x=>Math.exp(x-max)),sum=exp.reduce((a,b)=>a+b,0);
  return {hidden:h,logits,probabilities:exp.map(x=>x/sum)};
}
export function validSelector(artifact){
  const model=artifact?.model,vocab=artifact?.vocabulary;
  if(artifact?.version!==SELECTOR_VERSION||!model||!vocab||vocab.encoding!==undefined&&vocab.encoding!==SEMANTIC_SELECTOR_ENCODING)return false;
  const {input,hidden,classes,weights}=model;
  return Number.isInteger(input)&&input>0&&input<=4096&&Number.isInteger(hidden)&&hidden>0&&hidden<=64&&
    Number.isInteger(classes)&&classes>1&&classes<=1000&&Array.isArray(weights)&&
    weights.length===input*hidden+hidden+hidden*classes+classes&&Array.from(weights).every(x=>Number.isFinite(x)&&Math.abs(x)<100)&&
    Array.isArray(vocab.terms)&&vocab.terms.length===input&&Array.from(vocab.terms).every(t=>typeof t==='string'&&t.length>0&&t.length<=160)&&new Set(vocab.terms).size===input&&
    Array.isArray(vocab.idf)&&vocab.idf.length===input&&Array.from(vocab.idf).every(x=>Number.isFinite(x)&&x>0)&&
    Array.isArray(artifact.sources)&&artifact.sources.length===classes&&new Set(artifact.sources.map(s=>s?.url)).size===classes&&Array.from(artifact.sources).every(s=>
      typeof s?.url==='string'&&/^https:\/\/garciloga\.com\/guias\/[a-z0-9-]+$/.test(s.url)&&siteUrl(s.url)===s.url&&typeof s.sha256==='string'&&/^[a-f0-9]{64}$/.test(s.sha256));
}
export function selectNeuralSource(artifact,question){
  if(!validSelector(artifact))return {status:'invalid_model',ranking:[]};
  if(!assessNaraInput(question).allowed||!publicOnlyQuestionSafe(question))return {status:'rejected',ranking:[]};
  const vector=selectorVector(question,artifact.vocabulary);
  // Repeated generic bigrams must not stand in for knowledge of the topic.
  // This is a conservative vocabulary gate, not a semantic OOD guarantee.
  if(vector.known<2||vector.knownContent<2||vector.knownContent/(vector.totalContent||1)<0.5)
    return {status:'insufficient_evidence',ranking:[]};
  const output=selectorForward(artifact.model,vector);
  const ranking=output.probabilities.map((score,index)=>({url:artifact.sources[index].url,score})).sort((a,b)=>b.score-a.score||a.url.localeCompare(b.url));
  // Softmax is a ranking signal, not calibrated answer confidence.
  const accepted=ranking[0].score>=0.35&&ranking[0].score-ranking[1].score>=0.10&&vector.known/(vector.total||1)>=0.25;
  return {status:accepted?'candidate':'insufficient_evidence',ranking:ranking.slice(0,3),knownTerms:vector.known};
}
