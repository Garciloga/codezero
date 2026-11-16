// Experimental encoder. Existing artifacts must never silently use these inputs.
import {faqPairFeatures,FAQ_PAIR_FEATURES} from './faq-pair-features.mjs';
import {lexicalTokens} from './site-retrieval-v2.mjs';
export const CANDIDATE_PAIR_SCHEMA='faq-pair-structure-candidate-v1';
export const CANDIDATE_PAIR_FEATURES=Object.freeze([...FAQ_PAIR_FEATURES,
 'raw_heading_precision','raw_answer_precision','raw_title_precision',
 'heading_bigram_coverage','answer_bigram_coverage','query_heading_length_ratio']);
const overlap=(a,b)=>[...a].filter(t=>b.has(t)).length;
const precision=(q,f)=>overlap(q,f)/(f.size||1);
const bigrams=text=>{
 const words=lexicalTokens(text);
 return new Set(words.slice(1).map((word,i)=>words[i]+'\u0000'+word));
};
export function candidateFaqPairFeatures(q,f,question){
 const queryBigrams=bigrams(question),headingBigrams=bigrams(f.question),bodyBigrams=bigrams(f.answer);
 return [...faqPairFeatures(q,f),precision(q.raw,f.rawHeading),precision(q.raw,f.rawBody),
  precision(q.raw,new Set(lexicalTokens(f.title))),
  overlap(queryBigrams,headingBigrams)/(queryBigrams.size||1),
  overlap(queryBigrams,bodyBigrams)/(queryBigrams.size||1),
  Math.min(q.raw.size,f.rawHeading.size)/(Math.max(q.raw.size,f.rawHeading.size)||1)];
}
