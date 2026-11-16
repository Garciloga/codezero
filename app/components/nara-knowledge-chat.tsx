'use client';
import {useEffect,useRef,useState,type FormEvent,type KeyboardEvent} from 'react';
import styles from './nara-knowledge-chat.module.css';
import {questionsEquivalent} from '../../lib/nara/site-question-equivalence.mjs';
import {NARA_KNOWLEDGE_SUGGESTIONS} from '../../lib/nara/site-suggestions.mjs';

type Source={url:string;title:string;score:number;lastVerifiedAt?:string|null};
type Segment={text:string;url:string;title:string};
type Answer={status:'grounded_excerpt'|'insufficient_evidence';answer:string;sources:Source[];
  engine:string;generative:false;indexedCandidates?:number;
  answerMode?:'single'|'list'|'steps'|'multi_entity'|'no_published_price';
  segments?:Segment[];
  confidence?:{level:'none'|'low'|'moderate';basis:string}};
type Turn={id:number;question:string;answer?:Answer;error?:string;reused?:boolean};

const CONFIDENCE={none:'Sin evidencia',low:'Confianza baja',moderate:'Confianza moderada'} as const;
const MAX_TURNS=6;

function verifiedDate(value:string|null|undefined){
  if(!value)return null;
  const date=new Date(value);
  return Number.isFinite(date.getTime())?
    date.toLocaleDateString('es-MX',{year:'numeric',month:'short',day:'numeric'}):null;
}

function AnswerBody({answer}:{answer:Answer}){
  const grounded=answer.status==='grounded_excerpt';
  const multi=answer.answerMode==='multi_entity'&&(answer.segments?.length??0)>1;
  return <>
    <div className={styles.answerHead}>
      <strong>{!grounded?'No encontré evidencia suficiente':
        answer.answerMode==='no_published_price'?'Sin precio publicado':'Esto dicen las páginas de Garciloga'}</strong>
      {answer.confidence&&<span className={`${styles.badge} ${styles[answer.confidence.level]}`}
        title={answer.confidence.basis}>{CONFIDENCE[answer.confidence.level]}</span>}
    </div>
    {multi?answer.segments!.map((segment,index)=><blockquote key={index} className={styles.excerpt}>
        <p>{segment.text}</p>
        <a href={segment.url} target="_blank" rel="noopener noreferrer">{segment.title}</a>
      </blockquote>):
      grounded?<blockquote className={styles.excerpt}><p>{answer.answer}</p></blockquote>:
      <p className={styles.plain}>{answer.answer} Prueba con otras palabras o abre un ticket de soporte.</p>}
    {answer.sources.length>0&&<div className={styles.sources}>
      <span>Fuentes</span>
      <ul>{answer.sources.map(source=><li key={source.url}>
        <a href={source.url} target="_blank" rel="noopener noreferrer">{source.title}</a>
        {verifiedDate(source.lastVerifiedAt)&&<small>Verificado: {verifiedDate(source.lastVerifiedAt)}</small>}
      </li>)}</ul>
    </div>}
  </>;
}

/**
 * Nara knowledge chat: asks /api/nara/conocimiento, which answers only with
 * literal, cited excerpts of public Garciloga pages. The conversation lives in
 * component memory for this tab only; nothing is persisted or sent elsewhere.
 */
export default function NaraKnowledgeChat({authenticated,loginHref='/login?next=%2Fhelp',compact=false}:{
  authenticated:boolean;loginHref?:string;compact?:boolean
}){
  const [question,setQuestion]=useState('');
  const [loading,setLoading]=useState(false);
  const [turns,setTurns]=useState<Turn[]>([]);
  const nextId=useRef(1);
  const thread=useRef<HTMLDivElement>(null);

  useEffect(()=>{
    const node=thread.current;
    if(node)node.scrollTop=node.scrollHeight;
  },[turns,loading]);

  async function ask(text:string){
    const value=text.trim();
    if(loading||!value||!authenticated)return;
    setQuestion('');
    const prior=turns.find(turn=>turn.answer&&questionsEquivalent(turn.question,value));
    const id=nextId.current++;
    if(prior){
      setTurns(prev=>[...prev,{id,question:value,answer:prior.answer,reused:true}].slice(-MAX_TURNS));
      return;
    }
    setTurns(prev=>[...prev,{id,question:value}].slice(-MAX_TURNS));
    setLoading(true);
    let update:Partial<Turn>;
    try{
      const result=await fetch('/api/nara/conocimiento',{
        method:'POST',credentials:'same-origin',
        headers:{'Content-Type':'application/json'},body:JSON.stringify({question:value})
      });
      const data=await result.json().catch(()=>null);
      update=result.ok&&data?.status?{answer:data as Answer}:
        {error:data?.warning??(result.status===401?'Inicia sesión para preguntarle a Nara.':
          result.status===429?'Hiciste muchas preguntas seguidas. Espera unos minutos e inténtalo de nuevo.':
          'No fue posible consultar el conocimiento de Garciloga en este momento.')};
    }catch{update={error:'No se pudo conectar. Comprueba tu conexión e inténtalo nuevamente.'};}
    setTurns(prev=>prev.map(turn=>turn.id===id?{...turn,...update}:turn));
    setLoading(false);
  }

  function submit(event:FormEvent<HTMLFormElement>){event.preventDefault();void ask(question);}
  function onKeyDown(event:KeyboardEvent<HTMLTextAreaElement>){
    if(event.key==='Enter'&&!event.shiftKey&&!event.nativeEvent.isComposing){
      event.preventDefault();void ask(question);
    }
  }

  return <section className={`${styles.panel} ${compact?styles.compact:''}`} aria-labelledby="nara-knowledge-title">
    <header className={styles.hero}>
      <span className={styles.avatar} aria-hidden="true">N<i/></span>
      <div className={styles.heading}>
        <p className={styles.eyebrow}>NARA · ASISTENTE DE GARCILOGA</p>
        <h2 id="nara-knowledge-title">Pregúntale a Nara</h2>
        <p className={styles.subtitle}>Responde con extractos de las páginas públicas de Garciloga y te muestra de dónde salen.</p>
      </div>
      <span className={styles.scope}>Solo contenido público</span>
    </header>

    <div ref={thread} className={styles.thread} role="log" aria-live="polite" aria-busy={loading}>
      <div className={styles.assistant}>
        <p>Hola, soy Nara. Pregúntame por planes, programas, Prisma, Talent, la app o las políticas de Garciloga.</p>
        {authenticated&&turns.length===0&&<div className={styles.suggestions} aria-label="Preguntas sugeridas">
          {NARA_KNOWLEDGE_SUGGESTIONS.map(item=><button key={item} type="button" onClick={()=>void ask(item)} disabled={loading}>{item}</button>)}
        </div>}
        {!authenticated&&<p className={styles.login}><a className="btn" href={loginHref}>Inicia sesión para preguntar</a></p>}
      </div>
      {turns.map(turn=><div key={turn.id} className={styles.turn}>
        <p className={styles.user}>{turn.question}</p>
        {turn.answer&&<div className={styles.assistant}>
          {turn.reused&&<p className={styles.note}>Ya lo preguntaste en esta sesión; te muestro la misma respuesta.</p>}
          <AnswerBody answer={turn.answer}/>
        </div>}
        {turn.error&&<div className={`${styles.assistant} ${styles.errorBubble}`} role="alert">{turn.error}</div>}
        {!turn.answer&&!turn.error&&<div className={`${styles.assistant} ${styles.typing}`} aria-label="Nara está buscando">
          <span/><span/><span/>
        </div>}
      </div>)}
    </div>

    <form onSubmit={submit} className={styles.form}>
      <label htmlFor="nara-knowledge-question" className={styles.srOnly}>Escribe tu pregunta para Nara</label>
      <div className={styles.inputRow}>
        <textarea id="nara-knowledge-question" rows={1} maxLength={280}
          placeholder={authenticated?'Escribe tu pregunta… (Enter para enviar)':'Inicia sesión para preguntarle a Nara'}
          value={question} onChange={event=>setQuestion(event.target.value)} onKeyDown={onKeyDown}
          disabled={loading||!authenticated}/>
        <button type="submit" className={styles.send} disabled={loading||!authenticated||!question.trim()}
          aria-label="Enviar pregunta">
          <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M4 12h13M12 5l7 7-7 7" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"/></svg>
        </button>
      </div>
      <p className={styles.disclaimer}>Nara cita páginas publicadas; no genera respuestas ni consulta datos privados de tu cuenta u organización. No incluyas datos confidenciales. Comprueba la fuente para precios, planes o requisitos legales.</p>
    </form>
  </section>;
}
