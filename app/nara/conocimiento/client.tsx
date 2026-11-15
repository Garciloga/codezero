'use client';
import {useState,type FormEvent} from 'react';
import styles from './site-brain.module.css';
import {questionsEquivalent} from '../../../lib/nara/site-question-equivalence.mjs';

type Source={url:string;title:string;score:number;lastVerifiedAt?:string|null};
type Answer={status:'grounded_excerpt'|'insufficient_evidence';answer:string;sources:Source[];
  engine:string;generative:false;indexedCandidates?:number;
  answerMode?:'single'|'list'|'steps'|'multi_entity'|'no_published_price';
  segments?:{text:string;url:string;title:string}[];
  confidence?:{level:'none'|'low'|'moderate';basis:string}};
type Turn={question:string;answer:Answer};
const CONFIDENCE={none:'Sin evidencia',low:'Confianza baja',moderate:'Confianza moderada'} as const;
function verifiedDate(value:string|null|undefined){
  if(!value)return null;
  const date=new Date(value);
  return Number.isFinite(date.getTime())?
    date.toLocaleDateString('es-MX',{year:'numeric',month:'short',day:'numeric'}):null;
}
export default function NativeSiteBrainChat(){
  const [question,setQuestion]=useState('');
  const [loading,setLoading]=useState(false);
  const [answer,setAnswer]=useState<Answer|null>(null);
  const [error,setError]=useState('');
  const [reused,setReused]=useState(false);
  // Session-only history: kept in component memory, never persisted or sent anywhere.
  const [history,setHistory]=useState<Turn[]>([]);
  async function ask(event:FormEvent<HTMLFormElement>){
    event.preventDefault();
    if(loading||!question.trim())return;
    const prior=history.find(turn=>questionsEquivalent(turn.question,question));
    if(prior){setError('');setAnswer(prior.answer);setReused(true);return;}
    setReused(false);
    setLoading(true);setError('');setAnswer(null);
    try{
      const result=await fetch('/api/nara/conocimiento',{
        method:'POST',credentials:'same-origin',
        headers:{'Content-Type':'application/json'},body:JSON.stringify({question:question.trim()})
      });
      const data=await result.json();
      if(!result.ok||!data?.status){
        setError(data?.warning??(result.status===401?'Inicia sesión para consultar la biblioteca.':
          'No fue posible consultar el conocimiento de Garciloga en este momento.'));
        return;
      }
      setAnswer(data as Answer);
      setHistory(prev=>[{question:question.trim(),answer:data as Answer},...prev].slice(0,5));
    }catch{setError('No se pudo conectar. Comprueba tu conexión e inténtalo nuevamente.');}
    finally{setLoading(false);}
  }
  return <section className={styles.panel} aria-label="Consulta el conocimiento de Garciloga">
    <form onSubmit={ask} className={styles.form}>
      <label htmlFor="nara-native-question">¿Qué necesitas saber sobre Garciloga?</label>
      <textarea id="nara-native-question" rows={3} maxLength={280}
        placeholder="Ej. ¿Cómo funciona Garciloga Prisma?"
        value={question} onChange={event=>setQuestion(event.target.value)}
        disabled={loading} required />
      <div className={styles.actions}>
        <span>Solo se consulta contenido público de Garciloga. No incluyas datos confidenciales.</span>
        <button className="btn" type="submit" disabled={loading||!question.trim()}>
          {loading?'Consultando…':'Preguntar a Nara'}
        </button>
      </div>
    </form>
    {error&&<p className={styles.error} role="alert">{error}</p>}
    {answer&&<article className={styles.answer} aria-live="polite">
      <h2>{answer.status!=='grounded_excerpt'?'No encontré evidencia suficiente':
        answer.answerMode==='no_published_price'?'Sin precio publicado':'Información encontrada'}</h2>
      {answer.confidence&&<p className={styles.note}><strong>{CONFIDENCE[answer.confidence.level]}.</strong> {answer.confidence.basis}</p>}
      {reused&&<p className={styles.note}>Ya consultaste una pregunta equivalente en esta sesión; se muestra esa respuesta.</p>}
      {answer.answerMode==='multi_entity'&&answer.segments&&answer.segments.length>1?
        answer.segments.map((segment,index)=><p key={index}>{segment.text}{'\n'}
          <small>Fuente: <a href={segment.url} target="_blank" rel="noopener noreferrer">{segment.title}</a></small></p>):
        <p>{answer.answer}</p>}
      {answer.sources.length>0&&<div className={styles.sources}>
        <h3>Fuentes verificables</h3>
        <ul>{answer.sources.map(source=><li key={source.url}>
          <a href={source.url} target="_blank" rel="noopener noreferrer">{source.title}</a>{verifiedDate(source.lastVerifiedAt)&&
            <small> · Verificado: {verifiedDate(source.lastVerifiedAt)}</small>}
        </li>)}</ul>
      </div>}
      <p className={styles.note}>Extracto de páginas publicadas, no una respuesta generada por un modelo. Comprueba la fuente si necesitas datos actuales de precios, planes o requisitos legales.</p>
    </article>}
    {history.length>1&&<div className={styles.sources}>
      <h3>Consultas de esta sesión</h3>
      <ul>{history.slice(1).map((turn,index)=><li key={index}>
        {turn.question} — {turn.answer.status==='grounded_excerpt'?
          <a href={turn.answer.sources[0]?.url} target="_blank" rel="noopener noreferrer">{turn.answer.sources[0]?.title}</a>:
          'sin evidencia suficiente'}
      </li>)}</ul>
      <p className={styles.note}>Solo se guarda en esta pestaña; se borra al cerrarla.</p>
    </div>}
  </section>;
}
