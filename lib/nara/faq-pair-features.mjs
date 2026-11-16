// Source-independent FAQ relevance features. No user identity or source-ID embedding.
import {normalizeText} from './site-brain.mjs';
import {lexicalTokens} from './site-retrieval-v2.mjs';
import {normalizedFaqTerms} from './faq-normalization.mjs';
import {actionAudienceText,actionAudience} from './faq-audience.mjs';
import {questionEvidenceRequirements,unmetEvidenceRequirements} from './question-evidence-requirements.mjs';
export const FAQ_PAIR_SCHEMA='faq-pair-features-v1';
export const FAQ_PAIR_FEATURES=Object.freeze(['heading_coverage','answer_coverage','title_coverage','all_jaccard',
 'raw_heading_coverage','raw_answer_coverage','raw_all_coverage','action_agreement','audience_agreement',
 'question_shape_agreement','answer_requirements','named_subject']);
const tokens=text=>new Set(lexicalTokens(text));
const normal=text=>normalizedFaqTerms(actionAudienceText(text));
const common=(a,b)=>[...a].filter(t=>b.has(t)).length;
const cover=(a,b)=>common(a,b)/(a.size||1);
function shape(text){
 const value=normalizeText(text);
 if(/\b(?:cuantos?|cuantas?|rango|maximo|minimo|limite)\b/.test(value))return 'quantity';
 if(/^por que\b/.test(value))return 'reason';
 if(/\bque (?:informacion|datos)\b/.test(value))return 'fields';
 if(/^(?:donde|en que|desde que)\b/.test(value))return 'location';
 if(/^como\b|\bque pasos\b/.test(value))return 'procedure';
 return 'other';
}
export function prepareFaqPairRecords(records){
 return records.map(f=>({...f,heading:normal(f.question),body:normal(f.answer),titleTerms:normal(f.title),
  all:normal(f.title+' '+f.question+' '+f.answer),rawHeading:tokens(f.question),rawBody:tokens(f.answer),
  rawAll:tokens(f.title+' '+f.question+' '+f.answer),actionAudience:actionAudience(f.question),shape:shape(f.question)}));
}
export function prepareFaqPairQuestion(question){
 return {normal:normal(question),raw:tokens(question),actionAudience:actionAudience(question),
  shape:shape(question),requirements:questionEvidenceRequirements(question)};
}
export function faqPairFeatures(q,f){
 const n=common(q.normal,f.all),a=q.actionAudience,b=f.actionAudience;
 const missing=unmetEvidenceRequirements(q.requirements,{answer:f.answer,title:f.title});
 return [cover(q.normal,f.heading),cover(q.normal,f.body),cover(q.normal,f.titleTerms),n/(q.normal.size+f.all.size-n||1),
  cover(q.raw,f.rawHeading),cover(q.raw,f.rawBody),cover(q.raw,f.rawAll),
  !a.action||!b.action?0.5:Number(a.action===b.action),!a.audience||!b.audience?0.5:Number(a.audience===b.audience),
  q.shape==='other'?0.5:Number(q.shape===f.shape),Number(!missing.length),Number(!missing.some(t=>t.startsWith('named_subject:')))];
}
export const faqPairQuantity=question=>shape(question)==='quantity';
