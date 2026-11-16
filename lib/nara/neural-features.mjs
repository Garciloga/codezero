import {lexicalTokens} from './site-retrieval-v2.mjs';
import {normalizeText,siteUrl} from './site-brain.mjs';
import {publicSiteTextSafe} from './site-evidence-safety.mjs';
const tokens=text=>new Set(lexicalTokens(text));
const intersection=(a,b)=>[...a].filter(x=>b.has(x)).length;
const cover=(q,d)=>q.size?intersection(q,d)/q.size:0;
const jaccard=(q,d)=>{const n=intersection(q,d);return n/(q.size+d.size-n||1);};
export const FEATURE_NAMES=Object.freeze([
  'query_length','title_coverage','title_jaccard','slug_coverage','body_coverage',
  'best_line_coverage','best_line_jaccard','exact_question','bigram_coverage',
  'title_exact_phrase','best_faq_coverage','best_faq_jaccard'
]);
export function allowedNeuralPage(page){
  return typeof page?.url==='string'&&siteUrl(page.url)===page.url&&typeof page.title==='string'&&
    typeof page.text==='string'&&page.text.length<=24000&&publicSiteTextSafe(page.title)&&publicSiteTextSafe(page.text);
}
// No query or private record is cached or persisted. Tokenization is shared with retrieval.
export function pairFeatures(question,page){
  if(typeof question!=='string'||question.length>280||!allowedNeuralPage(page))throw Error('INVALID_NARA_NEURAL_PAIR');
  const q=tokens(question),title=tokens(page.title),slug=tokens(new URL(page.url).pathname.replace(/[-/]/g,' '));
  const lines=page.text.split('\n').filter(Boolean).slice(0,300);
  const body=tokens(page.text),lineTokens=lines.map(tokens);
  const faqs=lines.flatMap(line=>{const end=line.indexOf('?');return end>=0?[tokens(line.slice(0,end+1))]:[];});
  const norm=normalizeText(question),normTitle=normalizeText(page.title);
  const words=[...q],bigrams=words.slice(1).map((w,i)=>words[i]+' '+w);
  const bodyNorm=normalizeText(page.text);
  const best=(sets,metric)=>sets.reduce((score,set)=>Math.max(score,metric(q,set)),0);
  return [Math.min(q.size/15,1),cover(q,title),jaccard(q,title),cover(q,slug),cover(q,body),
    best(lineTokens,cover),best(lineTokens,jaccard),norm.length>0&&lines.some(l=>normalizeText(l).includes(norm))?1:0,
    bigrams.length?bigrams.filter(b=>bodyNorm.includes(b)).length/bigrams.length:0,
    norm.length>0&&normTitle.includes(norm)?1:0,best(faqs,cover),best(faqs,jaccard)];
}
