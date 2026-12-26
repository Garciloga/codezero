'use client';
import {useState,type FormEvent} from 'react';
import {Button,TextField} from '../ui';

type Answer={title:string;excerpt:string;version:number;stale:boolean;url:string};
export type NaraCompanyCopy=Record<'intro'|'question'|'placeholder'|'ask'|'loading'|'sources'|'stale'|'none'|'sensitive'|'rate'|'error'|'privacy'|'openArticle',string>;

/** Pregunta a Nara sobre los artículos de Knowledge de una empresa. Las respuestas viven sólo en esta pestaña. */
export default function NaraCompanyKnowledge({organizationId,copy}:{organizationId:string;copy:NaraCompanyCopy}){
 const [question,setQuestion]=useState(''),[loading,setLoading]=useState(false),[message,setMessage]=useState<string|null>(null),[answers,setAnswers]=useState<Answer[]>([]);
 async function ask(event:FormEvent){
  event.preventDefault();
  const value=question.trim();if(!value||loading)return;
  setLoading(true);setMessage(null);setAnswers([]);
  try{
   const res=await fetch('/api/nara/empresa',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify({organizationId,question:value})});
   const data=await res.json().catch(()=>null);
   if(!res.ok)setMessage(res.status===429?copy.rate:data?.error==='INVALID_OR_SENSITIVE_QUESTION'?copy.sensitive:copy.error);
   else if(data?.status==='grounded_excerpt')setAnswers(data.answers);
   else setMessage(copy.none);
  }catch{setMessage(copy.error);}
  setLoading(false);
 }
 return <div style={{display:'grid',gap:12}}>
  <p>{copy.intro}</p>
  <form onSubmit={ask} style={{display:'grid',gap:10}}>
   <TextField label={copy.question} placeholder={copy.placeholder} value={question} onChange={setQuestion} maxLength={280} isRequired/>
   <div><Button type="submit" disabled={loading||!question.trim()}>{copy.ask}</Button></div>
  </form>
  <div aria-live="polite" aria-busy={loading} style={{display:'grid',gap:12}}>
   {loading&&<p>{copy.loading}</p>}
   {message&&<p role="status">{message}</p>}
   {answers.map(a=><article key={a.url} translate="no" style={{display:'grid',gap:6}}>
    <blockquote style={{margin:0,whiteSpace:'pre-line',overflowWrap:'anywhere'}}>{a.excerpt}</blockquote>
    <p style={{margin:0}}>{copy.sources}: <a href={a.url} aria-label={copy.openArticle+': '+a.title}>{a.title}</a> · v{a.version}</p>
    {a.stale&&<p role="note" style={{margin:0}}>{copy.stale}</p>}
   </article>)}
  </div>
  <small>{copy.privacy}</small>
 </div>;
}
