// Offline experiment only. No imports from brain.ts/routes and no online training.
import {createHash} from 'node:crypto';
import {lexicalTokens,siteAnswerTrained} from './site-retrieval-v2.mjs';
import {normalizeText} from './site-brain.mjs';
import {allowedNeuralPage} from './neural-features.mjs';
import {assessNaraInput} from '../nara-input-safety.mjs';
import {publicOnlyQuestionSafe} from './site-question-scope.mjs';
import {validSelector,selectNeuralSource} from './neural-selector.mjs';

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
export function rankFaqEvidence(index,question){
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
    return [{...quote,coverage,score:0.55*coverage+0.35*questionCoverage+0.10*jaccard}];
  }).sort((a,b)=>b.score-a.score||a.url.localeCompare(b.url)||a.faqIndex-b.faqIndex);
}
export function proposeFaqRescue(artifact,pages,records,question,index=undefined){
  if(!assessNaraInput(question).allowed||!publicOnlyQuestionSafe(question))return {answer:noAnswer(),mode:'rejected',reason:'input_boundary'};
  const baseline=siteAnswerTrained(pages,question);
  // Existing answers are preserved verbatim. This cannot repair inherited wrong citations.
  if(baseline.status==='grounded_excerpt')return {answer:baseline,mode:'baseline',reason:'existing_answer_preserved'};
  if(!validSelector(artifact)||digest(artifact.model.weights)!==artifact.weightsHash)
    return {answer:baseline,mode:'abstained',reason:'invalid_artifact'};
  const selector=selectNeuralSource(artifact,question);
  if(selector.status!=='candidate')return {answer:baseline,mode:'abstained',reason:'selector_did_not_accept'};
  const prepared=index??buildFaqEvidence(artifact,pages,records);
  if(!prepared||indexes.get(prepared)?.weightsHash!==artifact.weightsHash||indexes.get(prepared)?.sourceManifestHash!==digest(artifact.sources))
    return {answer:baseline,mode:'abstained',reason:'invalid_evidence_index'};
  const ranking=rankFaqEvidence(prepared,question),top=ranking[0];
  if(!top||top.url!==selector.ranking[0].url)return {answer:baseline,mode:'abstained',reason:'neural_faq_disagreement'};
  const other=ranking.find(row=>row.url!==top.url);
  if(top.score<0.55||other&&top.score-other.score<0.08)return {answer:baseline,mode:'abstained',reason:'ambiguous_faq'};
  // Evidence may have changed since the index was prepared. Check the quote and
  // its current public page again before returning even an offline proposal.
  const page=pages.find(p=>p.url===top.url),expected=artifact.sources.find(s=>s.url===top.url);
  if(!page||!allowedNeuralPage(page)||digest({url:page.url,title:page.title,text:page.text})!==expected?.sha256||
    !page.text.includes(top.question+' '+top.answer))return {answer:baseline,mode:'abstained',reason:'source_changed'};
  return {answer:{status:'grounded_excerpt',answer:top.answer,sources:[{url:top.url,title:top.title,score:top.score}],
    engine:'garciloga-faq-rescue-experiment',generative:false,learning:{passages:indexes.get(prepared).faqs.length,vocabulary:indexes.get(prepared).df.size}},
    mode:'rescue_proposal',reason:'neural_and_literal_faq_agree',faqIndex:top.faqIndex};
}
