/**
 * Local-only FAQ candidate finder for HUMAN REVIEW of Garciloga questions.
 *
 * Never call from an API route or from siteAnswerTrained. Scores are lexical
 * similarities, NOT confidence in factual correctness. Does not fetch webpages,
 * generate prose, train on challenge data or access private tenant records.
 *
 * The current supported use is an offline report in scripts/. A suggestion is
 * deliberately only a guide slug and FAQ index, without an answer/citation.
 */
const STOP=new Set(('a al algo ante como con cual cuales cuando de del desde donde el ella ellos en es esa ese esta este estas estos fue ha hay la las lo los me mi mis no o para pero por que quien se si sin son su sus te tengo tu tus un una unos unas y ya').split(' '));
const normalize=value=>String(value??'').normalize('NFKD')
 .replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
const grams=value=>{
 const out=new Map();
 for(const word of normalize(value).split(' ')){
  if(word.length<3||STOP.has(word))continue;
  const key='w:'+word;
  out.set(key,(out.get(key)||0)+1);
  const padded=' '+word+' ';
  for(let n=3;n<=5;n++)for(let i=0;i+n<=padded.length;i++){
   const gram='c:'+padded.slice(i,i+n);
   out.set(gram,(out.get(gram)||0)+1);
  }
 }
 return out;
};
function weightedFields(fields){
 const combined=new Map();
 for(const [value,weight] of fields){
  for(const [key,count] of grams(value)){
   combined.set(key,(combined.get(key)||0)+weight*(1+Math.log(count)));
  }
 }
 return combined;
}
function normalizeVector(input,idf){
 const result=new Map();
 let magnitude=0;
 for(const [key,weight] of input){
  const value=weight*idf(key);
  if(value===0)continue;
  result.set(key,value);
  magnitude+=value*value;
 }
 magnitude=Math.sqrt(magnitude)||1;
 for(const [key,weight] of result)result.set(key,weight/magnitude);
 return result;
}
/** Build candidate model from authored PUBLIC FAQ questions and answers only. */
export function buildFaqReviewModel(guides){
 if(!Array.isArray(guides))throw Error('PUBLIC_GUIDES_REQUIRED');
 const entries=[];
 for(const guide of guides){
  if(!guide||!Array.isArray(guide.faqs)||!/^[a-z0-9-]+$/.test(guide.slug))
   throw Error('INVALID_PUBLIC_GUIDE');
  for(let faqIndex=0;faqIndex<guide.faqs.length;faqIndex++){
   const faq=guide.faqs[faqIndex];
   if(!faq||typeof faq.q!=='string'||typeof faq.a!=='string'||!faq.q||!faq.a)
    throw Error('INVALID_PUBLIC_FAQ');
   entries.push({
    slug:guide.slug,faqIndex,
    title:guide.title,question:faq.q,
    fields:weightedFields([
     [faq.q,2],[faq.a,.35],[guide.title,.55],
     [(guide.keywords??[]).join(' '),.25]
    ])
   });
  }
 }
 const documentFrequency=new Map();
 for(const entry of entries)for(const term of entry.fields.keys())
  documentFrequency.set(term,(documentFrequency.get(term)||0)+1);
 const count=entries.length;
 const idf=term=>{
  const frequency=documentFrequency.get(term)??0;
  return Math.log(1+(count-frequency+.5)/(frequency+.5));
 };
 const vocabulary=entries.map(entry=>({
  slug:entry.slug,faqIndex:entry.faqIndex,question:entry.question,
  vector:normalizeVector(entry.fields,idf)
 }));
 return Object.freeze({entryCount:count,vocabulary,idf});
}
/** Return NO facts: a candidate hint to be validated by a human. */
export function suggestFaqForReview(model,question,options={}){
 if(!model||!Array.isArray(model.vocabulary)||typeof question!=='string'||
   question.length<4||question.length>280)return null;
 const minimumScore=options.minimumScore??.40;
 const minimumMargin=options.minimumMargin??.20;
 if(!Number.isFinite(minimumScore)||minimumScore<0||minimumScore>1||
    !Number.isFinite(minimumMargin)||minimumMargin<0||minimumMargin>1)
  throw Error('INVALID_CANDIDATE_THRESHOLDS');
 const query=normalizeVector(grams(question),model.idf);
 if(!query.size)return null;
 const ranked=model.vocabulary.map(entry=>{
  let similarity=0;
  for(const [term,weight] of query)similarity+=weight*(entry.vector.get(term)??0);
  return {slug:entry.slug,faqIndex:entry.faqIndex,score:similarity};
 }).sort((a,b)=>b.score-a.score||a.slug.localeCompare(b.slug)||a.faqIndex-b.faqIndex);
 const best=ranked[0];
 if(!best)return null;
 const otherGuide=ranked.find(x=>x.slug!==best.slug);
 const margin=best.score-(otherGuide?.score??0);
 return Object.freeze({
  suggestedGuide:best.slug,suggestedFaqIndex:best.faqIndex,
  similarity:Number(best.score.toFixed(5)),
  margin:Number(margin.toFixed(5)),
  reviewable:best.score>=minimumScore&&margin>=minimumMargin,
  reviewed:false,
  factualCorrect:null,
  warning:'Offline lexical candidate only; NEVER an authorized or verified answer.'
 });
}
