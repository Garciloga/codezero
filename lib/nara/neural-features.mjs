import {lexicalTokens} from './site-retrieval-v2.mjs';
import {normalizeText,siteUrl} from './site-brain.mjs';
import {publicSiteTextSafe} from './site-evidence-safety.mjs';
const tokens=text=>new Set(lexicalTokens(text));
const intersection=(a,b)=>[...a].filter(x=>b.has(x)).length;
const cover=(q,d)=>q.size?intersection(q,d)/q.size:0;
const jaccard=(q,d)=>{const n=intersection(q,d);return n/(q.size+d.size-n||1);};
// Cache only preprocessed public PAGE objects, never questions, sessions or answers.
// Weak keys do not keep request-local pages alive. Mutated evidence invalidates its entry.
const publicPages=new WeakMap();
export const FEATURE_NAMES=Object.freeze([
  'query_length','title_coverage','title_jaccard','slug_coverage','body_coverage',
  'best_line_coverage','best_line_jaccard','exact_question','bigram_coverage',
  'title_exact_phrase','best_faq_coverage','best_faq_jaccard'
]);
export function allowedNeuralPage(page){
  return typeof page?.url==='string'&&siteUrl(page.url)===page.url&&typeof page.title==='string'&&
    typeof page.text==='string'&&page.text.length<=24000&&publicSiteTextSafe(page.title)&&publicSiteTextSafe(page.text);
}
function preparePublicPage(page){
  const cached=publicPages.get(page);
  if(cached&&cached.url===page.url&&cached.title===page.title&&cached.text===page.text)return cached;
  const lines=page.text.split('\n').filter(Boolean).slice(0,300);
  const prepared={url:page.url,title:page.title,text:page.text,
    titleTokens:tokens(page.title),slugTokens:tokens(new URL(page.url).pathname.replace(/[-/]/g,' ')),
    body:tokens(page.text),lineTokens:lines.map(tokens),normalizedLines:lines.map(normalizeText),
    faqs:lines.flatMap(line=>{const end=line.indexOf('?');return end>=0?[tokens(line.slice(0,end+1))]:[];}),
    normTitle:normalizeText(page.title),bodyNorm:normalizeText(page.text)};
  publicPages.set(page,prepared);
  return prepared;
}
// No query or private record is cached or persisted. Tokenization is shared with retrieval.
export function pairFeatures(question,page){
  if(typeof question!=='string'||question.length>280||!allowedNeuralPage(page))throw Error('INVALID_NARA_NEURAL_PAIR');
  const q=tokens(question),prepared=preparePublicPage(page);
  const {titleTokens:title,slugTokens:slug,body,lineTokens,faqs,normTitle,bodyNorm,normalizedLines}=prepared;
  const norm=normalizeText(question);
  const words=[...q],bigrams=words.slice(1).map((w,i)=>words[i]+' '+w);
  const best=(sets,metric)=>sets.reduce((score,set)=>Math.max(score,metric(q,set)),0);
  return [Math.min(q.size/15,1),cover(q,title),jaccard(q,title),cover(q,slug),cover(q,body),
    best(lineTokens,cover),best(lineTokens,jaccard),norm.length>0&&normalizedLines.some(l=>l.includes(norm))?1:0,
    bigrams.length?bigrams.filter(b=>bodyNorm.includes(b)).length/bigrams.length:0,
    norm.length>0&&normTitle.includes(norm)?1:0,best(faqs,cover),best(faqs,jaccard)];
}
