import {actionAudienceCompatible,actionAudienceText} from './faq-audience.mjs';
// Offline retrieval rules. These equivalences are not learned facts or model weights.
import {normalizeText} from './site-brain.mjs';
import {lexicalTokens} from './site-retrieval-v2.mjs';
import {unmetEvidenceRequirements} from './question-evidence-requirements.mjs';
import {faqIntent,faqMatchesIntent,intentRetrievalQuestion} from './faq-intent.mjs';
const groups=[
 ['solicitud','solicitar','solicito','solicitas','solicite','pido','pedir','pides'],
 ['subir','subo','subes','agregar','agrego','agregas'],
 ['abrir','abro','abres','abre'],
 ['firmar','firmo','firmas','firma','firmado','firmada'],
 ['enviar','envio','envia','manda','mandar','mande'],
 ['recibo','recepcion','recibido','recibida','acuse'],
 ['internet','conexion','reconectar','reconecta'],
 ['informacion','datos'],
 ['mostrar','muestra','incluye','incluir'],
 ['confirmar','confirmo','confirma'],
 ['bloquear','bloquearse','bloquea','impide']
];
const aliases=new Map(groups.flatMap(words=>words.map(word=>[word,words[0]])));
// Procedural scaffolding must not outweigh the actual topic. Unknown topic words remain.
const scaffolding=new Set(['pasos','paso','seguir','sigo','seguirlos','debo','debe','debes','podria','unos','dias','dentro','apartado','correctas','correctos','tengo','pulsar','pulso']);
export function normalizedFaqTerms(value){
 const text=normalizeText(value).split(' ').filter(w=>!scaffolding.has(w)).map(w=>aliases.get(w)??w).join(' ');
 return new Set(lexicalTokens(text));
}
export function rankNormalizedFaqs(faqs,question,requirements,{intentAware=false,audienceAware=false}={}){
 const intent=faqIntent(question,requirements);
 const transform=audienceAware?actionAudienceText:value=>value;
 const text=normalizeText(transform(intentAware?intentRetrievalQuestion(question,intent):question));
 const outputQuery=/\bque (?:informacion|datos)\b.*\b(?:incluye|muestra|contiene|aparece|aparecen)\b/.test(text);
 const q=normalizedFaqTerms(outputQuery?text.replace(/\b(?:informacion|datos|incluye|muestra|contiene|aparece|aparecen)\b/g,' '):audienceAware?text:question);
 if(q.size<2)return [];
 const rows=faqs.map(f=>({faq:f,body:normalizedFaqTerms(transform(f.title+' '+f.question+' '+f.answer)),heading:normalizedFaqTerms(transform(f.question))}));
 const df=new Map();for(const row of rows)for(const term of row.body)df.set(term,(df.get(term)??0)+1);
 const weight=t=>1+Math.log((rows.length+1)/((df.get(t)??0)+1));
 const total=[...q].reduce((s,t)=>s+weight(t),0);
 const numeric=/\b(?:cuantos?|cuantas?|rango|maximo|minimo|limite)\b/.test(text);
 const why=/^por que\b/.test(text);
 const outputFields=/\bque (?:informacion|datos)\b.*\b(?:incluye|muestra|contiene|aparece|aparecen)\b/.test(text);
 const receipt=/\b(?:confirmar|confirmo|confirmacion|acuse)\b.*\b(?:recepcion|recibo|documento)\b/.test(text);
 return rows.flatMap(({faq,body,heading})=>{
  if(audienceAware&&!actionAudienceCompatible(question,faq))return [];
  if(intentAware&&!faqMatchesIntent(faq,intent))return [];
  if(unmetEvidenceRequirements(requirements,{answer:faq.answer,title:faq.title}).length)return [];
  if(numeric&&!/\d/.test(faq.answer))return [];
  if(why&&!/^por que\b/.test(normalizeText(faq.question)))return [];
  if(outputFields&&!/\b(?:que muestra|que datos|que informacion)\b/.test(normalizeText(faq.question)))return [];
  if(receipt&&!/\b(?:acuse|confirmar recibo)\b/.test(normalizeText(faq.question+' '+faq.answer)))return [];
  const matched=[...q].filter(t=>body.has(t));
  if(matched.length<2)return [];
  const coverage=matched.reduce((s,t)=>s+weight(t),0)/(total||1);
  if(coverage<0.5)return [];
  const headingCoverage=[...q].filter(t=>heading.has(t)).reduce((s,t)=>s+weight(t),0)/(total||1);
  const {questionTerms,bodyTerms,...quote}=faq;
  return [{...quote,coverage,score:0.8*coverage+0.2*headingCoverage}];
 }).sort((a,b)=>b.score-a.score||a.url.localeCompare(b.url)||a.faqIndex-b.faqIndex);
}
