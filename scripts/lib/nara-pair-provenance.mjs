import {hash} from './nara-neural-dataset.mjs';
import {normalizeText} from '../../lib/nara/site-brain.mjs';
import {prepareFaqPairQuestion,prepareFaqPairRecords} from '../../lib/nara/faq-pair-features.mjs';
import {candidateFaqPairFeatures} from '../../lib/nara/faq-pair-candidate-features.mjs';
import {allowedNeuralPage} from '../../lib/nara/neural-features.mjs';
import {assessNaraInput} from '../../lib/nara-input-safety.mjs';
import {publicOnlyQuestionSafe} from '../../lib/nara/site-question-scope.mjs';
import {redactQuestionForMemory} from '../../lib/nara/question-memory.mjs';
export function proveTrainingPair(e,{records,pages,sources}){
 if(!e||!['train','validation'].includes(e.partition)||![0,1].includes(e.label)||
  !Number.isInteger(e.targetIndex)||!Number.isInteger(e.candidateIndex)||e.targetIndex<0||e.candidateIndex<0||
  typeof e.queryText!=='string'||e.queryHash!==hash(normalizeText(e.queryText)))throw Error('PAIR_PROOF_INVALID_EVENT');
 if(!assessNaraInput(e.queryText).allowed||!publicOnlyQuestionSafe(e.queryText))throw Error('PAIR_PROOF_UNSAFE_QUERY');
 const target=records[e.targetIndex],candidate=records[e.candidateIndex];
 if(!target||!candidate||e.group!==hash(normalizeText(target.question))||
  (e.label===1)!==(e.targetIndex===e.candidateIndex))throw Error('PAIR_PROOF_LABEL_OR_TARGET_CHANGED');
 if(e.partition!==(parseInt(e.group.slice(0,8),16)%5===0?'validation':'train'))throw Error('PAIR_PROOF_PARTITION_CHANGED');
 const literal=f=>{
  const page=pages.find(p=>p.url===f.url),source=sources.find(s=>s.url===f.url);
  if(!page||!source||!allowedNeuralPage(page)||hash(page)!==source.sha256||!page.text.includes(f.question+' '+f.answer))throw Error('PAIR_PROOF_NONLITERAL_SOURCE');
  return {url:f.url,faqIndex:f.faqIndex,question:f.question,answer:f.answer,pageHash:source.sha256};
 };
 const targetProof=literal(target),candidateProof=literal(candidate);
 const q=prepareFaqPairQuestion(e.queryText),f=prepareFaqPairRecords([candidate])[0];
 const vector=candidateFaqPairFeatures(q,f,e.queryText).map((v,i)=>[i,v]).filter(([,v])=>v!==0);
 if(hash(vector)!==e.featureHash)throw Error('PAIR_PROOF_FEATURES_CHANGED');
 const safe=redactQuestionForMemory(e.queryText);
 return {partition:e.partition,label:e.label,featureHash:e.featureHash,queryHash:e.queryHash,
  redactedQuery:safe?.storable?safe.text:null,targetGroup:e.group,target:targetProof,candidate:candidateProof,
  sameSource:target.url===candidate.url,independentReview:'pending',labelsChanged:false};
}
