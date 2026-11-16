import {equivalentFieldInstructions} from './faq-field-equivalence.mjs';
// Offline experiment only. No imports from brain.ts/routes and no online training.
import {createHash} from 'node:crypto';
import {lexicalTokens,siteAnswerTrained} from './site-retrieval-v2.mjs';
import {normalizeText} from './site-brain.mjs';
import {allowedNeuralPage} from './neural-features.mjs';
import {assessNaraInput} from '../nara-input-safety.mjs';
import {publicOnlyQuestionSafe} from './site-question-scope.mjs';
import {validSelector,selectNeuralSource} from './neural-selector.mjs';
import {questionEvidenceRequirements,unmetEvidenceRequirements} from './question-evidence-requirements.mjs';

import {rankNormalizedFaqs} from './faq-normalization.mjs';

const digest=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
const terms=text=>new Set([...lexicalTokens(text),...(/\bnara\b/.test(normalizeText(text))?['nara']:[])]);
const named=['nara','prisma','talent','android','iphone','ios','qr'];
// Opaque indexes contain public evidence only. A caller cannot inject or mutate
// a prepared FAQ answer/score by passing a lookalike object.
const indexes=new WeakMap();
const noAnswer=()=>({status:'insufficient_evidence',answer:'No encontré información suficiente para proponer una respuesta verificable.',
  sources:[],engine:'garciloga-faq-rescue-experiment',generative:false,learning:{passages:0,vocabulary:0}});
export function buildFaqEvidence(artifact,pages,records){
  if(!validSelector(artifact)||digest(artifact.model.weights)!==artifact.weightsHash)return null;
  const expected=new Map(artifact.sources.map(source=>[source.url,source.sha256]));
  const evidence=new Map();
  for(const page of pages){
    if(!allowedNeuralPage(page))continue;
    const hash=digest({url:page.url,title:page.title,text:page.text});
    if(expected.get(page.url)===hash)evidence.set(page.url,page);
  }
  const faqs=[];
  for(const row of records){
    const page=evidence.get(row.url);
    if(!page||typeof row.question!=='string'||typeof row.answer!=='string'||row.answer.length<30||row.answer.length>900||
      !page.text.includes(row.question+' '+row.answer))continue;
    faqs.push({url:row.url,question:row.question,answer:row.answer,faqIndex:row.faqIndex,title:page.title,
      questionTerms:terms(row.question),bodyTerms:terms(row.question+' '+row.answer)});
  }
  const df=new Map();
  for(const faq of faqs)for(const term of faq.bodyTerms)df.set(term,(df.get(term)||0)+1);
  const handle=Object.freeze({faqCount:faqs.length});
  indexes.set(handle,{faqs,df,weightsHash:artifact.weightsHash,sourceManifestHash:digest(artifact.sources)});
  return handle;
}
export function rankFaqEvidence(index,question,requirements=undefined){
  const state=indexes.get(index);
  if(!state?.faqs.length)return [];
  const q=terms(question),normalized=normalizeText(question);
  if(q.size<2)return [];
  const weight=term=>1+Math.log((state.faqs.length+1)/((state.df.get(term)||0)+1));
  const total=[...q].reduce((sum,t)=>sum+weight(t),0);
  const required=named.filter(term=>new RegExp('\\b'+term+'\\b').test(normalized));
  const quantity=/\b(cuantos?|cuantas?|rango|limite|maximo|minimo)\b/.test(normalized);
  return state.faqs.flatMap(faq=>{
    const content=normalizeText(faq.question+' '+faq.answer);
    if(requirements&&unmetEvidenceRequirements(requirements,{answer:faq.answer,title:faq.title}).length)return [];
    if(required.some(term=>!new RegExp('\\b'+term+'\\b').test(content)))return [];
    if(quantity&&!/\d/.test(faq.answer))return [];
    const matched=[...q].filter(t=>faq.bodyTerms.has(t));
    if(matched.length<2)return [];
    const coverage=matched.reduce((sum,t)=>sum+weight(t),0)/(total||1);
    if(coverage<0.5)return [];
    const questionCoverage=[...q].filter(t=>faq.questionTerms.has(t)).reduce((sum,t)=>sum+weight(t),0)/(total||1);
    const common=[...q].filter(t=>faq.questionTerms.has(t)).length;
    const jaccard=common/(q.size+faq.questionTerms.size-common||1);
    const {questionTerms,bodyTerms,...quote}=faq;
    const focused=requirements&&requirements.kind!=='plain';
    return [{...quote,coverage,score:focused?0.80*coverage+0.20*questionCoverage:0.55*coverage+0.35*questionCoverage+0.10*jaccard}];
  }).sort((a,b)=>b.score-a.score||a.url.localeCompare(b.url)||a.faqIndex-b.faqIndex);
}
export function proposeFaqRescue(artifact,pages,records,question,index=undefined){
  if(!assessNaraInput(question).allowed||!publicOnlyQuestionSafe(question))return {answer:noAnswer(),mode:'rejected',reason:'input_boundary'};
  const baseline=siteAnswerTrained(pages,question);
  // Existing answers are preserved verbatim. This cannot repair inherited wrong citations.
  if(baseline.status==='grounded_excerpt')return {answer:baseline,mode:'baseline',reason:'existing_answer_preserved'};
  return proposeFaqAlternative(artifact,pages,records,question,index,baseline);
}
function currentFaqEvidence(artifact,pages,faq){
  const page=pages.find(p=>p.url===faq.url),expected=artifact.sources.find(s=>s.url===faq.url);
  return !!page&&allowedNeuralPage(page)&&digest({url:page.url,title:page.title,text:page.text})===expected?.sha256&&
    page.text.includes(faq.question+' '+faq.answer);
}
function proposeFaqAlternative(artifact,pages,records,question,index,baseline,requirements=undefined,repair=false,existingEvidence=undefined,normalized=false){
  if(!validSelector(artifact)||digest(artifact.model.weights)!==artifact.weightsHash)
    return {answer:baseline,mode:'abstained',reason:'invalid_artifact'};
  const selector=selectNeuralSource(artifact,question);
  // For repairs, the network is only a source-ordering signal; explicit answer
  // requirements and literal evidence must also pass. Never expose its score as confidence.
  const prepared=index??buildFaqEvidence(artifact,pages,records);
  if(!prepared||indexes.get(prepared)?.weightsHash!==artifact.weightsHash||indexes.get(prepared)?.sourceManifestHash!==digest(artifact.sources))
    return {answer:baseline,mode:'abstained',reason:'invalid_evidence_index'};
  const ranking=normalized?rankNormalizedFaqs(indexes.get(prepared).faqs,question,requirements,{intentAware:normalized==='intent'||normalized==='audience',audienceAware:normalized==='audience'}):rankFaqEvidence(prepared,question,requirements);
  const existingSource=existingEvidence?.url;
  const contextual=repair&&requirements?.kind==='recipient'&&existingSource
    ?recipientFaqInKnownContext(indexes.get(prepared),question,existingEvidence,requirements):null;
  // For recipient/session requests, a unique explicit FAQ in the already cited
  // source can repair the excerpt without making a new source-selection decision.
  const sameSource=contextual?[contextual]:repair&&['recipient','session_requirement'].includes(requirements?.kind)
    ?ranking.filter(row=>row.url===existingSource):[];
  const sameSourceSupported=sameSource[0]?.score>=0.55&&(!sameSource[1]||sameSource[0].score-sameSource[1].score>=0.08);
  const top=sameSourceSupported?sameSource[0]:ranking[0];
  if(!sameSourceSupported&&(repair?!selector.ranking?.length:selector.status!=='candidate'))
    return {answer:baseline,mode:'abstained',reason:'selector_did_not_accept'};
  if(!top||!sameSourceSupported&&top.url!==selector.ranking[0].url)return {answer:baseline,mode:'abstained',reason:'neural_faq_disagreement'};
  const other=ranking.find(row=>normalized?(row.url!==top.url||row.faqIndex!==top.faqIndex):row.url!==top.url);
  const resolvedByAcceptedSelector=repair&&requirements?.kind!=='plain'&&selector.status==='candidate';
  const competitors=normalized==='audience'&&requirements?.kind==='input_fields'
    ?ranking.filter(row=>row!==top&&top.score-row.score<0.08):[];
  const equivalentFields=selector.status==='candidate'&&competitors.length>0&&
    currentFaqEvidence(artifact,pages,top)&&competitors.every(row=>currentFaqEvidence(artifact,pages,row)&&equivalentFieldInstructions(top,row));
  if(top.score<0.55||!sameSourceSupported&&other&&top.score-other.score<0.08&&!resolvedByAcceptedSelector&&!equivalentFields)
    return {answer:baseline,mode:'abstained',reason:'ambiguous_faq'};
  // Evidence may have changed since the index was prepared. Check the quote and
  // its current public page again before returning even an offline proposal.
  if(!currentFaqEvidence(artifact,pages,top))return {answer:baseline,mode:'abstained',reason:'source_changed'};
  return {answer:{status:'grounded_excerpt',answer:top.answer,sources:[{url:top.url,title:top.title,score:top.score}],
    engine:'garciloga-faq-rescue-experiment',generative:false,learning:{passages:indexes.get(prepared).faqs.length,vocabulary:indexes.get(prepared).df.size}},
    mode:sameSourceSupported?'same_source_repair_proposal':repair?'repair_proposal':'rescue_proposal',
    reason:sameSourceSupported?'literal_faq_in_existing_source':equivalentFields?'equivalent_literal_field_instructions':'neural_and_literal_faq_agree',faqIndex:top.faqIndex};
}

function recipientFaqInKnownContext(state,question,existingEvidence,requirements){
  const sourceFaqs=state.faqs.filter(row=>row.url===existingEvidence.url);
  const q=terms(question),known=[...q].filter(t=>state.df.has(t));
  if(known.length<2)return null;
  const anchor=[...known].sort((a,b)=>state.df.get(a)-state.df.get(b)||a.localeCompare(b))[0];
  // A retained source must itself establish the question's rare topic before
  // another FAQ in that article may supply its uniquely explicit recipient.
  const context=terms(existingEvidence.title+' '+existingEvidence.answer);
  if(!context.has(anchor)||[...q].filter(t=>context.has(t)).length<2)return null;
  const candidates=sourceFaqs.filter(row=>questionEvidenceRequirements(row.question).kind==='recipient'&&
    !unmetEvidenceRequirements(requirements,{answer:row.answer,title:row.title}).length);
  if(candidates.length!==1)return null;
  const weight=t=>1+Math.log((state.faqs.length+1)/((state.df.get(t)||0)+1));
  const total=[...q].reduce((sum,t)=>sum+weight(t),0);
  const coverage=[...q].filter(t=>context.has(t)).reduce((sum,t)=>sum+weight(t),0)/(total||1);
  if(coverage<0.55)return null;
  const {questionTerms,bodyTerms,...quote}=candidates[0];
  return {...quote,score:coverage,coverage};
}

export function proposeReviewedFaqAnswer(artifact,pages,records,question,index=undefined,normalized=false){
  if(!assessNaraInput(question).allowed||!publicOnlyQuestionSafe(question))return {answer:noAnswer(),mode:'rejected',reason:'input_boundary'};
  const baseline=siteAnswerTrained(pages,question);
  const requirements=questionEvidenceRequirements(question);
  if(baseline.status!=='grounded_excerpt')return proposeFaqAlternative(artifact,pages,records,question,index,baseline,requirements,false,undefined,normalized);
  const missing=unmetEvidenceRequirements(requirements,{answer:baseline.answer,title:baseline.sources[0]?.title??''});
  if(!missing.length)return {answer:baseline,mode:'baseline',reason:'bounded_evidence_checks_passed'};
  const result=proposeFaqAlternative(artifact,pages,records,question,index,noAnswer(),requirements,true,
    {url:baseline.sources[0]?.url,title:baseline.sources[0]?.title??'',answer:baseline.answer},normalized);
  return {...result,review:{rejectedBaseline:true,missing}};
}

// Separate offline experiment; original rescue/review behavior remains unchanged.
export function proposeNormalizedFaqAnswer(artifact,pages,records,question,index=undefined){
  const previous=proposeReviewedFaqAnswer(artifact,pages,records,question,index);
  if(previous.answer.status==='grounded_excerpt'||previous.mode==='rejected')return previous;
  return proposeReviewedFaqAnswer(artifact,pages,records,question,index,true);
}

// Preserve normalized proposals; classify intent only for remaining abstentions.
export function proposeIntentFaqAnswer(artifact,pages,records,question,index=undefined){
  const previous=proposeNormalizedFaqAnswer(artifact,pages,records,question,index);
  if(previous.answer.status==='grounded_excerpt'||previous.mode==='rejected')return previous;
  return proposeReviewedFaqAnswer(artifact,pages,records,question,index,'intent');
}

// An offline candidate may only supplement abstentions, never replace reference answers.
export function proposeSupplementalFaqAnswer(primary,candidate,pages,records,question,index=undefined,candidateIndex=undefined,{audienceAware=false}={}){
  const previous=proposeIntentFaqAnswer(primary,pages,records,question,index);
  if(previous.answer.status==='grounded_excerpt'||previous.mode==='rejected')return previous;
  if(!validSelector(primary)||digest(primary.model.weights)!==primary.weightsHash||
     !validSelector(candidate)||digest(candidate.model.weights)!==candidate.weightsHash||
     digest(primary.sources)!==digest(candidate.sources))
    return {...previous,reason:'invalid_supplemental_artifact'};
  const propose=audienceAware?proposeAudienceFaqAnswer:proposeIntentFaqAnswer;
  const proposal=propose(candidate,pages,records,question,candidateIndex);
  return proposal.answer.status==='grounded_excerpt'
    ?{...proposal,supplemental:true,supplementalModelHash:candidate.weightsHash}:previous;
}

export function proposeAudienceFaqAnswer(artifact,pages,records,question,index=undefined){
  const previous=proposeIntentFaqAnswer(artifact,pages,records,question,index);
  if(previous.answer.status==='grounded_excerpt'||previous.mode==='rejected')return previous;
  return proposeReviewedFaqAnswer(artifact,pages,records,question,index,'audience');
}
