/**
 * Equivalent-question detection by lexical fingerprint. Local, deterministic,
 * no model: two questions are equivalent when they share the same content
 * terms (after stop-word removal and light stemming).
 */
import {lexicalTokens} from './site-retrieval-v2.mjs';
import {normalizeText} from './site-brain.mjs';

export function questionFingerprint(question){
  if(typeof question!=='string'||question.length>280)return [];
  // Numbers are meaningful (plan limits, durations) but are too short for the lexical tokenizer.
  const numbers=normalizeText(question).match(/\b\d+\b/g)??[];
  return [...new Set([...lexicalTokens(question),...numbers])].sort();
}
export function questionsEquivalent(a,b,{threshold=0.8}={}){
  const x=questionFingerprint(a),y=questionFingerprint(b);
  if(!x.length||!y.length)return false;
  const setY=new Set(y);
  const shared=x.filter(t=>setY.has(t)).length;
  const union=new Set([...x,...y]).size;
  // Questions that differ in a number or a rare product name are NOT equivalent.
  const nums=s=>s.filter(t=>/\d/.test(t)).join(',');
  if(nums(x)!==nums(y))return false;
  return shared/union>=threshold;
}
