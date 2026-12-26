import {forward,sigmoid,validNetwork} from './neural-network.mjs';
import {allowedNeuralPage,pairFeatures} from './neural-features.mjs';
import {assessNaraInput} from '../nara-input-safety.mjs';
import {publicOnlyQuestionSafe} from './site-question-scope.mjs';
import {LEARNED_SOURCE_WEIGHTS} from './learned-lexicon.mjs';
import {siteAnswerTrained} from './site-retrieval-v2.mjs';

// The network only orders evidence; it cannot create a source or bypass retrieval.
export function neuralSourceWeights(artifact,pages,question){
  if(!validNetwork(artifact?.model)||!assessNaraInput(question).allowed||!publicOnlyQuestionSafe(question))return {};
  const result={};
  for(const page of pages.slice(0,1000)){
    if(!allowedNeuralPage(page))continue;
    const score=forward(artifact.model,pairFeatures(question,page)).score;
    // Learned relevance is uncalibrated, not confidence. Bound its influence to ±10%.
    const factor=0.9+0.2*sigmoid(score);
    const approved=LEARNED_SOURCE_WEIGHTS[page.url]??1;
    result[page.url]=Math.max(0.8,Math.min(1.2,approved*factor));
  }
  return result;
}

/** First release: neural advice cannot replace the deterministic primary citation,
 * change an abstention, or inflate lexical confidence. Raw ranking is evaluated
 * separately so the guard never hides model limitations in reported metrics.
 */
export function guardedNeuralAnswer(artifact,pages,question){
  const baseline=siteAnswerTrained(pages,question);
  if(!validNetwork(artifact?.model))return {answer:baseline,accepted:false,reason:'invalid_model'};
  // The guard can never promote an abstention. Do not score evidence or repeat
  // retrieval when its only permitted outcome is already known.
  if(baseline.status!=='grounded_excerpt')return {answer:baseline,accepted:false,reason:'baseline_abstained'};
  try{
    const weights=neuralSourceWeights(artifact,pages,question);
    if(!Object.keys(weights).length)return {answer:baseline,accepted:false,reason:'no_safe_candidates'};
    const proposal=siteAnswerTrained(pages,question,{sourceWeights:weights});
    const citationSet=answer=>answer.sources.map(s=>s.url).sort().join('\n');
    if(proposal.status!==baseline.status||proposal.sources[0]?.url!==baseline.sources[0]?.url||citationSet(proposal)!==citationSet(baseline))
      return {answer:baseline,accepted:false,reason:'citation_or_abstention_changed'};
    const scores=new Map(baseline.sources.map(s=>[s.url,s.score]));
    return {answer:{...proposal,sources:proposal.sources.map(s=>({...s,score:scores.get(s.url)??s.score}))},
      accepted:true,reason:'same_verified_citations'};
  }catch{return {answer:baseline,accepted:false,reason:'inference_failed'};}
}
