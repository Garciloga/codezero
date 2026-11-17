// Offline candidate only. Softmax ranks evidence; it is not answer confidence.
import {createHash} from 'node:crypto';
import {selectorForward} from './neural-selector.mjs';
import {FAQ_PAIR_SCHEMA,FAQ_PAIR_FEATURES,prepareFaqPairRecords,prepareFaqPairQuestion,faqPairFeatures,faqPairQuantity,faqPairRangeSupported} from './faq-pair-features.mjs';
import {allowedNeuralPage} from './neural-features.mjs';
import {assessNaraInput} from '../nara-input-safety.mjs';
import {publicOnlyQuestionSafe} from './site-question-scope.mjs';
import {actionAudienceCompatible} from './faq-audience.mjs';
import {unmetEvidenceRequirements} from './question-evidence-requirements.mjs';
const digest=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
// Fixed before evaluating development questions; no automatic calibration/promotion.
export const FAQ_PAIR_MIN_SCORE=0.75,FAQ_PAIR_MIN_MARGIN=0.15;
export function validFaqPairArtifactUsing(a,{version,schema,featureNames,input,parameters}){
 const m=a?.model;
 return a?.version===version&&a.featureSchema===schema&&
  JSON.stringify(a.featureNames)===JSON.stringify(featureNames)&&m?.input===input&&m.hidden===16&&m.classes===2&&
  Array.isArray(m.weights)&&m.weights.length===parameters&&Array.from(m.weights).every(v=>Number.isFinite(v)&&Math.abs(v)<100)&&
  digest(m.weights)===a.weightsHash&&Array.isArray(a.sources)&&a.sources.length>1&&a.sources.length<=1000&&
  new Set(a.sources.map(s=>s?.url)).size===a.sources.length&&Array.from(a.sources).every(s=>/^https:\/\/garciloga\.com\/guias\/[a-z0-9-]+$/.test(s?.url)&&/^[a-f0-9]{64}$/.test(s?.sha256))&&
  digest(a.sources)===a.provenance?.corpusHash&&a.restrictions?.privateData===false&&a.restrictions?.productionApproved===false;
}
export function validFaqPairArtifact(a){
 return validFaqPairArtifactUsing(a,{version:'nara-faq-pair-ranker-v1',schema:FAQ_PAIR_SCHEMA,featureNames:FAQ_PAIR_FEATURES,input:12,parameters:242});
}
export function rankFaqPairEvidenceUsing(artifact,pages,records,question,{validate=validFaqPairArtifact,encode=faqPairFeatures,trace=false}={}){
 if(!validate(artifact))return {ranking:[],reason:'invalid_faq_pair_artifact'};
 if(!assessNaraInput(question).allowed||!publicOnlyQuestionSafe(question))return {ranking:[],reason:'input_boundary'};
 const verified=new Map();
 for(const source of artifact.sources){
  const page=pages.find(p=>p.url===source.url);
  if(!page||!allowedNeuralPage(page)||digest({url:page.url,title:page.title,text:page.text})!==source.sha256)
   return {ranking:[],reason:'faq_pair_source_changed'};
  verified.set(page.url,page);
 }
 const rejections=[];
 const reject=(row,reason)=>{
  if(trace)rejections.push({url:row.url,faqIndex:row.faqIndex,reason});
  return [];
 };
 const candidates=records.flatMap(row=>{
  const page=verified.get(row.url);
  return page&&typeof row.question==='string'&&typeof row.answer==='string'&&row.answer.length>=30&&row.answer.length<=900&&
   Number.isInteger(row.faqIndex)&&row.faqIndex>=0&&page.text.includes(row.question+' '+row.answer)
   ?[{...row,title:page.title}]:[];
 });
 const q=prepareFaqPairQuestion(question);
 const ranking=prepareFaqPairRecords(candidates).flatMap(f=>{
  if(!actionAudienceCompatible(question,f))return reject(f,'action_audience');
  if(unmetEvidenceRequirements(q.requirements,{answer:f.answer,title:f.title}).length)return reject(f,'evidence_requirements');
  if(faqPairQuantity(question)&&(!faqPairQuantity(f.question)||!/\d/.test(f.answer)||!faqPairRangeSupported(question,f.answer)))return reject(f,'quantity_evidence');
  const matching=[...q.raw].filter(t=>f.rawAll.has(t)).length;
  if(matching<2)return reject(f,'literal_overlap');
  const vector={values:encode(q,f,question).map((v,i)=>[i,v]).filter(([,v])=>v!==0)};
  const score=selectorForward(artifact.model,vector).probabilities[1];
  return [{url:f.url,title:f.title,question:f.question,answer:f.answer,faqIndex:f.faqIndex,
   neuralRankScore:score,literalCoverage:matching/(q.raw.size||1)}];
 }).sort((a,b)=>b.neuralRankScore-a.neuralRankScore||a.url.localeCompare(b.url)||a.faqIndex-b.faqIndex);
 return {ranking,reason:'faq_pair_evidence_ranked',...(trace?{trace:{verifiedRecords:candidates.length,unverifiedRecords:records.length-candidates.length,rejections}}:{})};
}
export function rankFaqPairEvidence(artifact,pages,records,question){return rankFaqPairEvidenceUsing(artifact,pages,records,question);}
export function proposeFaqPairSupplementUsing(artifact,pages,records,question,previous,{rank=rankFaqPairEvidence,engine='garciloga-faq-pair-experiment',answerReason='own_faq_pair_model_and_literal_evidence'}={}){
 if(!assessNaraInput(question).allowed||!publicOnlyQuestionSafe(question))return {answer:{status:'insufficient_evidence',answer:'No encontré evidencia pública suficiente.',sources:[],engine,generative:false,learning:{passages:0,vocabulary:0}},mode:'rejected',reason:'input_boundary'};
 if(previous.answer.status==='grounded_excerpt'||previous.mode==='rejected')return previous;
 const {ranking,reason}=rank(artifact,pages,records,question),top=ranking[0],second=ranking[1];
 if(!top)return {...previous,pairAttempt:reason};
 const diagnostics={topScore:top.neuralRankScore,runnerUpScore:second?.neuralRankScore??null,
  minimumScore:FAQ_PAIR_MIN_SCORE,minimumMargin:FAQ_PAIR_MIN_MARGIN,calibratedConfidence:false};
 if(top.neuralRankScore<FAQ_PAIR_MIN_SCORE)return {...previous,pairAttempt:'faq_pair_below_score',pairDiagnostics:diagnostics};
 if(second&&top.neuralRankScore-second.neuralRankScore<FAQ_PAIR_MIN_MARGIN)
  return {...previous,pairAttempt:'faq_pair_ambiguous',pairDiagnostics:diagnostics};
 return {answer:{status:'grounded_excerpt',answer:top.answer,sources:[{url:top.url,title:top.title,score:top.literalCoverage}],
  engine,generative:false,learning:{passages:records.length,vocabulary:0}},
  mode:'rescue_proposal',reason:answerReason,faqIndex:top.faqIndex,
  pairModelHash:artifact.weightsHash,neuralRankScore:top.neuralRankScore};
}

export function proposeFaqPairSupplement(artifact,pages,records,question,previous){return proposeFaqPairSupplementUsing(artifact,pages,records,question,previous);}
