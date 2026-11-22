'use client';
import {useEffect,useRef,useState,type FormEvent} from 'react';
import {BookOpen, CalendarDays, Clock3, FileText, GraduationCap, History, MessageSquarePlus, Send, ShieldCheck, Sparkles} from 'lucide-react';
import styles from './nara-knowledge-chat.module.css';
import {questionsEquivalent} from '../../lib/nara/site-question-equivalence.mjs';
import {NARA_KNOWLEDGE_SUGGESTIONS} from '../../lib/nara/site-suggestions.mjs';

type Source={url:string;title:string;score:number;lastVerifiedAt?:string|null};
type Segment={text:string;url:string;title:string};
type Handoff={reason:string;message:string;ticketPath:string};
type Answer={status:'grounded_excerpt'|'insufficient_evidence';answer:string;sources:Source[];
  engine:string;generative:false;indexedCandidates?:number;feedbackReceipt?:string;
  answerMode?:'single'|'list'|'steps'|'multi_entity'|'no_published_price'|'identity'|'self_knowledge';
  segments?:Segment[];notice?:string;
  confidence?:{level:'none'|'low'|'moderate';basis:string}|null;
  nara?:{identityVersion:string;disclosure:string;shortDisclosure:string;
    framing:{noSe?:string;alternativesText?:string;alternatives?:{title:string;url:string}[];handoff?:Handoff}}};
type Turn={id:number;question:string;answer?:Answer;error?:string;reused?:boolean;vote?:'up'|'down';voteFailed?:boolean;handoff?:Handoff};

const CONFIDENCE={none:'Sin evidencia',low:'Confianza baja',moderate:'Confianza moderada'} as const;
const MAX_TURNS=6;
// These buttons submit questions to the existing evidence-only endpoint, not to user data or private APIs.
const QUICK_ACTIONS=[
  {label:'Solicitar vacaciones',detail:'Time Off',question:'¿Cómo pido vacaciones?',Icon:CalendarDays},
  {label:'Registrar asistencia',detail:'Time Tracking',question:'¿Cómo checo mi entrada?',Icon:Clock3},
  {label:'Mis documentos',detail:'Documentos',question:'¿Dónde veo mis documentos y firmas en el celular?',Icon:FileText},
  {label:'Mis cursos',detail:'Academia',question:'¿Dónde veo mis cursos en el celular?',Icon:GraduationCap}
] as const;

function verifiedDate(value:string|null|undefined){
  if(!value)return null;
  const date=new Date(value);
  return Number.isFinite(date.getTime())?
    date.toLocaleDateString('es-MX',{year:'numeric',month:'short',day:'numeric'}):null;
}

function Check(){
  return <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12l5 5L20 7"/></svg>;
}
function Arrow(){
  return <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 12h14M13 5l7 7-7 7"/></svg>;
}
function External(){
  return <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M14 4h6v6M20 4l-9 9M19 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1h5"/></svg>;
}

/** Splits a "steps" answer into an optional short heading and its verbatim steps. */
function stepLines(text:string){
  const lines=text.split('\n').map(line=>line.trim()).filter(Boolean);
  const heading=lines.length>2&&lines[0].length<60&&!/[.:]$/.test(lines[0])?lines[0]:null;
  return {heading,steps:heading?lines.slice(1):lines};
}

function AnswerBody({answer}:{answer:Answer}){
  const grounded=answer.status==='grounded_excerpt';
  const framing=answer.nara?.framing;
  if(!grounded)return <>
    <div className={styles.answerHead}><strong>No encontré evidencia suficiente</strong>
      <span className={`${styles.badge} ${styles.none}`}>{CONFIDENCE.none}</span></div>
    <p className={styles.plain}>{framing?.noSe??'No encontré esto en las páginas públicas de Garciloga. Prueba con otras palabras o habla con una persona.'}</p>
    {framing?.alternatives&&framing.alternatives.length>0&&<p className={styles.plain}>{framing.alternativesText}{' '}
      {framing.alternatives.map(item=><a key={item.url} href={item.url} target="_blank" rel="noopener noreferrer" className={styles.inlineSource}><External/>{item.title}</a>)}</p>}
    {framing?.handoff&&<p className={styles.plain}>{framing.handoff.message}</p>}
  </>;
  const mode=answer.answerMode;
  if(mode==='identity'||mode==='self_knowledge')return <>
    <div className={styles.answerHead}><strong>{mode==='identity'?'Soy Nara':'Esto sé, según mi índice'}</strong></div>
    {answer.answer.split('\n').map((line,index)=><p key={index} className={styles.plain}>{line}</p>)}
  </>;
  const title=mode==='no_published_price'?'Sin precio publicado':
    mode==='steps'?`Así se hace, según ${answer.sources[0]?.title.split(' · ')[0]??'Garciloga'}`:
    'Esto dicen las páginas de Garciloga';
  const multi=mode==='multi_entity'&&(answer.segments?.length??0)>1;
  const notice=mode==='no_published_price'&&answer.notice&&answer.answer.startsWith(answer.notice+'\n');
  const body=notice?answer.answer.slice(answer.notice!.length+1):answer.answer;
  const steps=mode==='steps'?stepLines(body):null;
  return <>
    <div className={styles.answerHead}>
      <strong>{title}</strong>
      {answer.confidence&&<span className={`${styles.badge} ${styles[answer.confidence.level]}`}
        title={answer.confidence.basis}>{CONFIDENCE[answer.confidence.level]}</span>}
    </div>
    {notice&&<p className={styles.notice}>{answer.notice}</p>}
    {multi?answer.segments!.map((segment,index)=><div key={index} className={styles.excerpt}>
        <p>{segment.text}</p>
        <a href={segment.url} target="_blank" rel="noopener noreferrer" className={styles.inlineSource}><External/>{segment.title}</a>
      </div>):
      steps?<div className={styles.excerpt}>
        {steps.heading&&<p className={styles.stepsHeading}>{steps.heading}</p>}
        <ol className={styles.steps}>{steps.steps.map((step,index)=><li key={index}>{step}</li>)}</ol>
      </div>:
      <blockquote className={styles.excerpt}><p>{body}</p></blockquote>}
    {framing?.handoff&&<p className={styles.plain}>{framing.handoff.message}</p>}
    {answer.sources.length>0&&<div className={styles.sources}>
      <span>{answer.sources.length===1?'Fuente':'Fuentes'}</span>
      {answer.sources.map(source=><a key={source.url} href={source.url} target="_blank" rel="noopener noreferrer" className={styles.sourceChip}>
        <External/>{source.title.split(' · ')[0]}
        {verifiedDate(source.lastVerifiedAt)&&<small>Verificado: {verifiedDate(source.lastVerifiedAt)}</small>}
      </a>)}
    </div>}
  </>;
}

/**
 * Nara knowledge search for the help center. Asks /api/nara/conocimiento,
 * which answers only with literal, cited excerpts of public Garciloga pages.
 * The conversation lives in component memory for this tab only. "Me sirvió / No me sirvió" sends only the vote
 * and the source shown (never the question or the answer) to /api/nara/conocimiento/feedback.
 */
export default function NaraKnowledgeChat({authenticated,loginHref='/login?next=%2Fhelp',initialQuestion='',ticketHref='/help/tickets'}:{
  authenticated:boolean;loginHref?:string;initialQuestion?:string;ticketHref?:string
}){
  const [question,setQuestion]=useState('');
  const [loading,setLoading]=useState(false);
  const [turns,setTurns]=useState<Turn[]>([]);
  const nextId=useRef(1);
  const asked=useRef(false);
  const thread=useRef<HTMLDivElement>(null);
  const input=useRef<HTMLInputElement>(null);

  useEffect(()=>{
    const last=thread.current?.lastElementChild as HTMLElement|null;
    if(turns.length&&last)last.scrollIntoView({block:'nearest',behavior:'smooth'});
  },[turns,loading]);

  async function ask(text:string){
    const value=text.trim().slice(0,280);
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

  useEffect(()=>{
    // A question typed in the Support launcher arrives as ?nara= and is asked once.
    if(asked.current||!authenticated||!initialQuestion.trim())return;
    asked.current=true;
    void ask(initialQuestion);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  },[authenticated,initialQuestion]);

  function submit(event:FormEvent<HTMLFormElement>){event.preventDefault();void ask(question);}
  async function vote(turn:Turn,helpful:boolean){
    if(turn.vote||!turn.answer?.feedbackReceipt)return;
    setTurns(prev=>prev.map(item=>item.id===turn.id?{...item,vote:helpful?'up':'down'}:item));
    // Only the vote and the source shown are sent: never the question or the answer text.
    try{
      const result=await fetch('/api/nara/conocimiento/feedback',{
        method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({helpful,source:turn.answer.sources[0]?.url??null,receipt:turn.answer.feedbackReceipt})
      });
      const data=await result.json().catch(()=>null);
      setTurns(prev=>prev.map(item=>item.id===turn.id?{...item,voteFailed:!result.ok,handoff:helpful?undefined:(data?.handoff??{reason:'no_me_sirvio',message:'Lamento que no te haya servido. Puedes abrir un ticket en Soporte con tu pregunta y una persona te responderá.',ticketPath:'/help/tickets'})}:item));
    }catch{
      setTurns(prev=>prev.map(item=>item.id===turn.id?{...item,voteFailed:true}:item));
    }
  }
  function reset(){setTurns([]);input.current?.focus();}

  return <div className={styles.root} data-nara-emerald-premium>
    <div className={styles.premiumTopbar}>
      <span className={styles.premiumBrand}><Sparkles size={19} aria-hidden="true"/> Nara AI <span>· Emerald Premium</span></span>
      <span className={styles.premiumEvidence}><ShieldCheck size={16} aria-hidden="true"/> Consultas con fuentes públicas</span>
    </div>
    <div className={styles.premiumLayout}>
      <aside className={styles.historyPanel} aria-label="Preguntas de esta conversación">
        <div className={styles.panelHeading}><History size={19} aria-hidden="true"/><h3>Mi conversación</h3></div>
        <button type="button" className={styles.newChat} onClick={reset} disabled={loading}>
          <MessageSquarePlus size={17} aria-hidden="true"/> Nueva conversación
        </button>
        <p className={styles.panelDescription}>Tus preguntas recientes en esta pestaña. No se guardan como historial permanente.</p>
        {turns.length ? <ol className={styles.historyList}>
          {turns.map(turn=><li key={turn.id}>
            <a href={'#nara-turn-'+turn.id} title={turn.question}>{turn.question}</a>
          </li>)}
        </ol> : <div className={styles.emptyHistory}><Sparkles size={20} aria-hidden="true"/><p>Tu conversación comenzará aquí.</p></div>}
        <a className={styles.historyGuide} href="/guias/preguntarle-a-nara"><BookOpen size={16} aria-hidden="true"/> Cómo usar Nara</a>
      </aside>

      <div className={styles.workspace}>
        <div className={styles.welcome}>
          <div className={styles.heroAvatar}><img src="/nara-avatar-face.jpg" alt="Avatar de Nara, asistente de Garciloga"/></div>
          <div className={styles.welcomeCopy}>
            <p className={styles.kicker}>TU ASISTENTE DE GARCILOGA</p>
            <h2>¡Hola! Soy Nara. <span aria-hidden="true">✦</span></h2>
            <p>Estoy aquí para ayudarte a utilizar Garciloga, resolver dudas y encontrar guías paso a paso.</p>
            <div className={styles.heroBenefits}><span><ShieldCheck size={15} aria-hidden="true"/> Fuentes verificadas</span><span><BookOpen size={15} aria-hidden="true"/> Guías de uso</span></div>
          </div>
        </div>

        {turns.length===0&&<section className={styles.startSection} aria-labelledby="nara-quick-title">
          <h3 id="nara-quick-title"><Sparkles size={20} aria-hidden="true"/> ¿En qué puedo ayudarte hoy?</h3>
          <div className={styles.quickActions}>
            {QUICK_ACTIONS.map(({label,detail,question:prompt,Icon})=><button type="button" key={label}
              onClick={()=>void ask(prompt)} disabled={loading||!authenticated} className={styles.quickAction}>
              <span className={styles.actionIcon}><Icon size={23} aria-hidden="true"/></span>
              <span><strong>{label}</strong><small>{detail}</small></span><span className={styles.actionArrow} aria-hidden="true">›</span>
            </button>)}
          </div>
          {authenticated&&<div className={styles.suggestions} aria-label="Más preguntas sugeridas">
            {NARA_KNOWLEDGE_SUGGESTIONS.map(item=><button key={item} type="button" onClick={()=>void ask(item)} disabled={loading}>{item}</button>)}
          </div>}
        </section>}

        {turns.length>0&&<section className={styles.conversation} aria-label="Conversación con Nara">
          <div className={styles.conversationHead}>
            <span className={styles.miniAvatar} aria-hidden="true"><img src="/nara-avatar-face.jpg" alt=""/></span>
            <strong>Nara AI</strong><span className={styles.sessionTag}>Sesión actual</span>
          </div>
          <div ref={thread} className={styles.thread} role="log" aria-live="polite" aria-busy={loading}>
            {turns.map(turn=><div key={turn.id} id={'nara-turn-'+turn.id} className={styles.turn}>
              <p className={styles.user}>{turn.question}</p>
              {turn.answer&&<article className={styles.assistant}>
                {turn.reused&&<p className={styles.note}>Ya lo preguntaste en esta sesión; te muestro la misma respuesta.</p>}
                <AnswerBody answer={turn.answer}/>
                {turn.answer.feedbackReceipt&&<div className={styles.feedback}>
                  {turn.vote===undefined?<>
                    <span>¿Te sirvió esta respuesta?</span>
                    <button type="button" onClick={()=>void vote(turn,true)}>Me sirvió</button>
                    <button type="button" onClick={()=>void vote(turn,false)}>No me sirvió</button>
                  </>:<span role="status">
                    Gracias por avisarnos.
                    {turn.voteFailed&&' (No pudimos guardar tu valoración.)'}
                    {turn.vote==='down'&&<>{' '}{turn.handoff?.message??''}{' '}
                      <a href={ticketHref+'?q='+encodeURIComponent(turn.question)}>Abrir un ticket</a></>}
                  </span>}
                </div>}
              </article>}
              {turn.error&&<div className={styles.assistant+' '+styles.errorBubble} role="alert">{turn.error}</div>}
              {!turn.answer&&!turn.error&&<div className={styles.assistant+' '+styles.typing} aria-label="Nara está buscando">
                <span/><span/><span/>
              </div>}
            </div>)}
          </div>
          <p className={styles.disclaimer}>Nara cita páginas publicadas; no genera respuestas ni consulta datos privados de tu cuenta u organización. No incluyas datos confidenciales. Comprueba la fuente para precios, planes o requisitos legales.</p>
        </section>}

        <form onSubmit={submit} className={styles.search} role="search" aria-label="Pregúntale a Nara">
          <Sparkles className={styles.inputSparkle} size={23} aria-hidden="true"/>
          <label htmlFor="nara-knowledge-question" className={styles.srOnly}>Escribe tu pregunta para Nara</label>
          <input ref={input} id="nara-knowledge-question" type="text" maxLength={280} autoComplete="off"
            placeholder={authenticated?'Escribe tu pregunta a Nara…':'Inicia sesión para preguntarle a Nara'}
            value={question} onChange={event=>setQuestion(event.target.value)} disabled={loading||!authenticated}/>
          <button type="submit" className={styles.ask} aria-label="Enviar pregunta" disabled={loading||!authenticated||!question.trim()}>
            <span>Enviar</span><Send size={20} aria-hidden="true"/>
          </button>
        </form>
        {!authenticated&&<p className={styles.login}><a className={styles.loginLink} href={loginHref}>Inicia sesión para preguntar</a> Nara responde a cuentas de Garciloga.</p>}
        <p className={styles.privacyLine} data-nara-disclosure><ShieldCheck size={15} aria-hidden="true"/> Nara es un asistente automático. Solo responde con contenido público verificado; no ve información de tu cuenta.</p>
      </div>

      <aside className={styles.sourcesPanel} aria-label="Guías y recursos de soporte">
        <div className={styles.panelHeading}><BookOpen size={20} aria-hidden="true"/><h3>Guías rápidas</h3></div>
        <p className={styles.panelDescription}>Información pública de Garciloga. Las fuentes de cada respuesta aparecen en el chat.</p>
        <nav className={styles.sourceLinks} aria-label="Guías públicas">
          <a href="/guias/pedir-vacaciones"><CalendarDays size={18} aria-hidden="true"/><span>Solicitar vacaciones<small>Time Off</small></span><span aria-hidden="true">›</span></a>
          <a href="/guias/registrar-asistencia"><Clock3 size={18} aria-hidden="true"/><span>Registrar asistencia<small>Time Tracking</small></span><span aria-hidden="true">›</span></a>
          <a href="/guias/mis-documentos"><FileText size={18} aria-hidden="true"/><span>Consultar documentos<small>Mi espacio</small></span><span aria-hidden="true">›</span></a>
          <a href="/guias/preguntarle-a-nara"><Sparkles size={18} aria-hidden="true"/><span>Cómo usar Nara<small>Centro de ayuda</small></span><span aria-hidden="true">›</span></a>
        </nav>
        <div className={styles.sourceFooter}>
          <ShieldCheck size={20} aria-hidden="true"/>
          <strong>Conocimiento con evidencia</strong>
          <p>Si Nara no encuentra una página verificada, lo indicará en lugar de inventar una respuesta.</p>
          <a href="/guias">Explorar todas las guías <span aria-hidden="true">→</span></a>
        </div>
        <a className={styles.humanSupport} href={ticketHref}>¿Necesitas ayuda humana? Abrir un ticket <span aria-hidden="true">→</span></a>
      </aside>
    </div>
  </div>;
}
