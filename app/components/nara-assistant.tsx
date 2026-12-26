'use client';

import LocalizedClient from './localization/client';
import {useEffect, useMemo, useRef, useState, useTransition, type FormEvent} from 'react';
import Link from 'next/link';
import {useRouter} from 'next/navigation';
import {type NaraFaq} from '../../lib/nara-guidance.mjs';
import {getNaraConversationTurn,isNaraTicketStatusQuestion,NARA_MAX_TURNS} from '../../lib/nara-dialogue.mjs';
import {type NaraTicketStatus} from '../../lib/nara-ticket-status.mjs';
import {NARA_TICKET_DRAFT_KEY} from '../../lib/nara-ticket-draft.mjs';
import {stageNaraTicketHandoff} from '../../lib/nara-handoff.mjs';
import {createNaraCaseSummary} from '../../lib/nara-case-summary.mjs';
import {inspectNaraSensitiveDetails} from '../../lib/nara-privacy-check.mjs';
import {assessNaraInput} from '../../lib/nara-input-safety.mjs';
import {getNaraVerifiedArticleAction} from '../../lib/nara-article-actions.mjs';
import {NARA_PREPARE_BUTTON_LABEL} from '../../lib/nara-support-copy.mjs';
import {parseNaraTicketNumber} from '../../lib/nara-ticket-lookup.mjs';
import {getNaraSupportPreparation} from '../../lib/nara-support-preparation.mjs';
import {createNaraSharedSummary} from '../../lib/nara-shared-summary.mjs';

const STARTERS=[
  {label:'Acceso a mi cuenta',question:'No puedo iniciar sesión en mi cuenta'},
  {label:'App Android',question:'Tengo un problema con la aplicación Android'},
  {label:'Facturación',question:'Necesito ayuda con la facturación de mi plan'},
  {label:'Garciloga Prisma',question:'Tengo un problema en Garciloga Prisma'}
] as const;
import styles from './nara-assistant.module.css';

type Props = {faqs: NaraFaq[];userId: string|null;ticketStatuses:NaraTicketStatus[];ticketStatusesUnavailable:boolean;
  /** Garciloga Evolution F7: link to the separate Nara Desarrollo profesional mode (null hides the switch). */
  career?:{href:string;support:string;development:string}|null};

function NaraVerifiedArticleLink({faq,onOpen}:{faq:NaraFaq;onOpen:()=>void}){
  const action=getNaraVerifiedArticleAction(faq);
  return <LocalizedClient>{action?<Link prefetch={false} className={styles.articleAction} href={action.href} onClick={onOpen}>
    {action.label}
  </Link>:null}</LocalizedClient>;
}

export default function NaraAssistant({faqs,userId,ticketStatuses,ticketStatusesUnavailable,career=null}:Props){
  const router=useRouter();
  const [isRefreshing,startRefresh]=useTransition();
  const [question,setQuestion]=useState('');
  const [ticketNumber,setTicketNumber]=useState('');
  const [ticketLookupError,setTicketLookupError]=useState('');
  const questionInput=useRef<HTMLInputElement>(null);
  const conversationViewport=useRef<HTMLDivElement>(null);
  const [turns,setTurns]=useState<string[]>([]);
  const [resolved,setResolved]=useState(false);
  const [faqHelpful,setFaqHelpful]=useState<'yes'|'no'|null>(null);
  const [handoffError,setHandoffError]=useState<string|null>(null);
  const [inputWasBlocked,setInputWasBlocked]=useState(false);
  const [excludedDetails,setExcludedDetails]=useState<number[]>([]);
  const [focusAfterEdit,setFocusAfterEdit]=useState(false);
  const replies=useMemo(()=>turns.map((_,index)=>getNaraConversationTurn(turns.slice(0,index+1),faqs)),[turns,faqs]);
  const latest=replies.at(-1)??null;
  const inputAssessment=useMemo(()=>assessNaraInput(question),[question]);
  const statusQuestion=isNaraTicketStatusQuestion(turns[0]??'');
  const summary=useMemo(()=>statusQuestion?null:createNaraCaseSummary(turns),[turns,statusQuestion]);
  const sharedSummary=useMemo(()=>createNaraSharedSummary(summary,excludedDetails),[summary,excludedDetails]);
  const privacyWarnings=useMemo(()=>inspectNaraSensitiveDetails(sharedSummary?[sharedSummary.question,...sharedSummary.details]:[]),[sharedSummary]);
  const supportPreparation=useMemo(()=>getNaraSupportPreparation(summary?.routing??null),[summary]);
  const completed=resolved||statusQuestion||turns.length>=NARA_MAX_TURNS;
  const recentCasesNeedingReply=ticketStatuses.filter(ticket=>ticket.needsReply).length;
  useEffect(()=>{
    if(focusAfterEdit&&!completed){
      questionInput.current?.focus();
      setFocusAfterEdit(false);
    }
  },[focusAfterEdit,completed]);
  // Only scroll Nara's bounded log after a local turn changes; never move keyboard
  // focus, scroll the entire document, or request more private data.
  useEffect(()=>{
    if(turns.length===0 && !resolved)return;
    const viewport=conversationViewport.current;
    if(viewport)viewport.scrollTop=viewport.scrollHeight;
  },[turns.length,resolved]);
  function ask(event:FormEvent<HTMLFormElement>){
    event.preventDefault();
    const next=question.trim();
    if(completed||!next)return;
    // Never add a detected secret to the conversation log, even through
    // Enter-key submission or a programmatic submit event.
    if(!assessNaraInput(next).allowed){
      setInputWasBlocked(true);
      return;
    }
    setInputWasBlocked(false);
    setTurns(old=>old.length>=NARA_MAX_TURNS||isNaraTicketStatusQuestion(old[0]??'')?old:[...old,next]);
    setFaqHelpful(null);
    setHandoffError(null);
    setQuestion('');
  }
  function openOwnedTicket(event:FormEvent<HTMLFormElement>){
    event.preventDefault();
    if(!userId)return;
    const id=parseNaraTicketNumber(ticketNumber);
    if(id===null){
      setTicketLookupError('Ingresa un número de caso válido, sin letras ni símbolos.');
      return;
    }
    setTicketLookupError('');
    // Do not query arbitrary ticket records in the client. The existing server
    // page requires a login and checks BOTH id and authenticated user_id.
    router.push(`/help/tickets/${id}`);
  }
  function clearPendingDraft(){
    try{sessionStorage.removeItem(NARA_TICKET_DRAFT_KEY)}catch{}
  }
  function editTurn(index:number){
    if(index<0||index>=turns.length)return;
    setQuestion(turns[index]);
    setTurns(old=>old.slice(0,index));
    setResolved(false);
    setFaqHelpful(null);
    setHandoffError(null);
    setInputWasBlocked(false);
    setExcludedDetails([]);
    clearPendingDraft();
    setFocusAfterEdit(true);
  }
  function prepareTicket(){
    if(!userId||!sharedSummary||resolved||privacyWarnings.length>0)return;
    let result:{ok:boolean;reason:string|null};
    try{
      result=stageNaraTicketHandoff(sessionStorage,userId,sharedSummary,Date.now());
    }catch{
      // Some browsers restrict even accessing sessionStorage.
      result={ok:false,reason:'unavailable'};
    }
    if(!result.ok){
      setHandoffError(result.reason==='sensitive'
        ?'Detecté información sensible. Corrige el resumen antes de transferirlo.'
        :'No pude transferir el borrador al formulario. Tu consulta sigue visible aquí; puedes intentar de nuevo o abrir el formulario sin resumen.');
      return;
    }
    setHandoffError(null);
    router.push('/help/tickets');
  }
  return <LocalizedClient><section id="nara" className={styles.panel} aria-labelledby="nara-title">
    <header className={styles.hero}>
      <div className={styles.brand} aria-hidden="true">N</div>
      <div>
        <div className={styles.eyebrow}>GARCILOGA CARE · VERSIÓN 0.2</div>
        <h2 id="nara-title" className={styles.title}>Nara <span className={styles.status}>● Guía disponible</span></h2>
        <p className={styles.subtitle}>Conversación guiada · sin IA generativa por ahora</p>
      </div>
    </header>
    {career&&<nav className={styles.modeSwitch} aria-label="Nara">
      <span aria-current="page">{career.support}</span>
      <Link prefetch={false} href={career.href}>{career.development}</Link>
    </nav>}
    <div ref={conversationViewport} className={styles.conversation} tabIndex={0}
      role="log" aria-live="polite" aria-label="Conversación con Nara"
      aria-relevant="additions">
      <div className={styles.assistantMessage}>
        <strong>¡Hola! Soy Nara. 💚</strong>
        <p>Cuéntame qué necesitas. Podemos conversar paso a paso y, si no encontramos una solución, preparar un ticket para el equipo de soporte. Mi biblioteca de respuestas está en revisión editorial, así que prefiero reconocer cuando no tengo una respuesta verificada.</p>
      </div>
      {turns.map((text,index)=>{
        const reply=replies[index];
        if(!reply)return null;
        return <div key={index} className={styles.exchange}>
          <div className={styles.userMessage}>{text}</div>
          <div className={styles.assistantMessage}>
            <p>{reply.response}</p>
            {reply.articles.length>0&&<div className={styles.articles}>
              {reply.articles.map((faq,i)=><article className={styles.article} key={i}>
                <strong>{faq.question}</strong>
                <p>{faq.answer}</p>
                <small>{faq.category==='Guía de Nara'?'Fuente: Guía verificada de Nara':`Fuente: Centro de ayuda · ${faq.category}`}</small>
                <NaraVerifiedArticleLink faq={faq} onOpen={clearPendingDraft} />
              </article>)}
            </div>}
            {index===turns.length-1&&reply.articles.length>0&&!resolved&&<div className={styles.faqFeedback} role="group" aria-label="Valoración de la respuesta de Nara">
              <strong>¿Esta información resolvió tu duda?</strong>
              {faqHelpful===null?<div className={styles.faqFeedbackButtons}>
                <button type="button" onClick={()=>{setFaqHelpful('yes');setResolved(true);setQuestion('');setHandoffError(null);clearPendingDraft()}}>
                  Sí, me ayudó
                </button>
                <button type="button" onClick={()=>{setFaqHelpful('no');if(!completed)questionInput.current?.focus()}}>
                  No, necesito más ayuda
                </button>
              </div>:faqHelpful==='no'?<p role="status">
                Gracias por indicarlo. Conservé tu consulta; puedes {completed?'preparar tu ticket o iniciar otra consulta.':'responder a la pregunta siguiente o preparar tu ticket sin empezar de nuevo.'}
              </p>:null}
            </div>}
            {reply.routing&&index===turns.length-1&&<p className={styles.hint}>
              Área sugerida: <strong>{reply.routing.label}</strong> (orientativa; podrás corregirla en el ticket).
            </p>}
            <p><strong>{reply.question}</strong></p>
          </div>
        </div>;
      })}
      {resolved&&<div className={styles.assistantMessage} role="status">
        <strong>Me alegra que te haya servido. 💚</strong>
        <p>La conversación terminó sin abrir ningún ticket. Si necesitas más ayuda, puedes iniciar otra consulta.</p>
      </div>}
    </div>
    <details className={styles.ticketTracking} id="nara-ticket-tracking" open={statusQuestion}>
      <summary>Seguimiento de mis casos de soporte</summary>
      {userId ? <>
        <p>Estos son los estados registrados en la última consulta. Puedes actualizarlos sin enviar una nueva conversación. Por privacidad, aquí no muestro asuntos ni mensajes.</p>
        <button type="button" className={styles.refreshCases} disabled={isRefreshing}
          onClick={()=>startRefresh(()=>router.refresh())}
          aria-label="Actualizar el estado de mis tickets">
          {isRefreshing?'Actualizando estados…':'Actualizar estados'}
        </button>
        {!ticketStatusesUnavailable&&recentCasesNeedingReply>0&&<p className={styles.replyNotice} role="status">
          {recentCasesNeedingReply===1?'Uno de tus casos recientes espera tu respuesta.':`${recentCasesNeedingReply} de tus casos recientes esperan tu respuesta.`}
          Puedes continuar directamente con soporte.
        </p>}
        {ticketStatusesUnavailable ? <p role="status">No pude consultar tus casos en este momento. Puedes abrir tu historial completo.</p> :
          ticketStatuses.length>0 ? <ul className={styles.caseList}>
            {ticketStatuses.map(ticket=><li key={ticket.id}>
              <Link prefetch={false} href={`/help/tickets/${ticket.id}`} aria-label={`Abrir caso número ${ticket.id}`}>Caso #{ticket.id}</Link>
              <div className={styles.caseStatus}>
                <span className={ticket.needsReply?styles.caseNeedsReply:undefined}>{ticket.status}</span>
                <p>{ticket.nextStep}</p>
              </div>
              {ticket.needsReply&&<Link prefetch={false} href={`/help/tickets/${ticket.id}#reply-body`}
                className={styles.replyLink} aria-label={`Continuar con soporte en el caso ${ticket.id}`}>Continuar con soporte</Link>}
            </li>)}
          </ul> : <p className="gds-empty-inline">Todavía no tienes casos registrados.</p>}
        <form className={styles.ticketLookup} onSubmit={openOwnedTicket}>
          <label htmlFor="nara-ticket-number">¿Buscas un caso antiguo? Ingresa su número.</label>
          <div className={styles.lookupRow}>
            <input id="nara-ticket-number" value={ticketNumber} inputMode="numeric"
              autoComplete="off" maxLength={16} aria-describedby="nara-ticket-lookup-help"
              aria-invalid={Boolean(ticketLookupError)}
              onChange={event=>{setTicketNumber(event.target.value);setTicketLookupError('')}} 
              placeholder="Ej. 123" />
            <button type="submit">Consultar mi caso</button>
          </div>
          <p id="nara-ticket-lookup-help">
            Solo podrás abrir casos que pertenezcan a tu cuenta. Si el número no corresponde a uno de tus casos, Garciloga no mostrará información.
          </p>
          {ticketLookupError&&<p className={styles.lookupError} role="alert">{ticketLookupError}</p>}
        </form>
        <Link prefetch={false} href="/help/tickets">Ver todos mis tickets</Link>
      </> : <>
        <p>Para consultar el estado de tus casos necesitas iniciar sesión. Nara no muestra tickets de otras cuentas.</p>
        <Link prefetch={false} href="/login?next=%2Fhelp">Iniciar sesión</Link>
      </>}
    </details>
    {turns.length===0&&!resolved&&<div className={styles.starters} aria-label="Temas frecuentes">
      <p>¿Por dónde empezamos? Puedes elegir un tema o escribir tu consulta.</p>
      <div className={styles.starterButtons}>{STARTERS.map(item=><button key={item.label} type="button"
        className={styles.starter} onClick={()=>{setQuestion(item.question);questionInput.current?.focus()}}>{item.label}</button>)}</div>
    </div>}
    {turns.length>0&&!resolved&&!statusQuestion&&<div className={styles.progressInfo}>
      <span>Diagnóstico guiado · {turns.length} de {NARA_MAX_TURNS} mensajes</span>
      <progress value={turns.length} max={NARA_MAX_TURNS} aria-label="Progreso del diagnóstico de Nara" />
    </div>}
    {summary&&!resolved&&<section className={styles.summary} aria-labelledby="nara-case-summary-title">
      <div className={styles.summaryHead}>
        <div>
          <h3 id="nara-case-summary-title" className={styles.summaryTitle}>Resumen de tu consulta</h3>
          <p>Esto es lo que me contaste. Puedes corregir tus mensajes antes de preparar un ticket.</p>
        </div>
        <span className={styles.summaryTag}>Sin enviar</span>
      </div>
      <ol className={styles.summaryList}>
        {[summary.question,...summary.details].map((text,index)=><li key={index} className={styles.summaryItem}>
          <div className={styles.summaryItemBody}>
            <strong>{index===0?'Consulta inicial':`Detalle ${index}`}</strong>
            <p>{text}</p>
            {index>0&&<label className={styles.shareChoice}>
              <input type="checkbox" checked={!excludedDetails.includes(index-1)}
                aria-label={`Incluir detalle ${index} en el ticket`} aria-controls="nara-share-preview"
                onChange={event=>{
                  setExcludedDetails(old=>event.target.checked?old.filter(value=>value!==index-1):[...old,index-1]);
                  setHandoffError(null);
                  clearPendingDraft();
                }}/>
              Incluir este detalle en el ticket
            </label>}
          </div>
          <button type="button" className={styles.edit} onClick={()=>editTurn(index)}
            aria-label={`Corregir ${index===0?'consulta inicial':`detalle ${index}`}`}>Corregir</button>
        </li>)}
      </ol>
      <div className={styles.sharePreview} id="nara-share-preview">
        <strong>Vista previa de lo que compartirás con soporte</strong>
        <p className={styles.shareCounter} role="status" aria-live="polite">
          Se compartirán {sharedSummary?.details.length??0} de {summary.details.length} detalles adicionales.
        </p>
        <p>Consulta inicial: {sharedSummary?.question}</p>
        {sharedSummary?.details.map((detail,index)=><p key={index}>Detalle incluido {index+1}: {detail}</p>)}
        {sharedSummary?.details.length===0&&<p>Sin detalles adicionales.</p>}
      </div>
      <p className={styles.summaryRouting}>
        <strong>Área sugerida:</strong> {summary.routing?.label??'Sin identificar'}.
        {summary.routing?' Podrás corregir la categoría y el módulo en el formulario de soporte.':' El equipo de soporte podrá clasificar el caso.'}
      </p>
    </section>}
    {summary&&!resolved&&<aside className={styles.supportPreparation} aria-labelledby="nara-support-preparation-title">
      <h3 id="nara-support-preparation-title">Información útil para soporte</h3>
      <p>Estas sugerencias son opcionales. Solo incluye datos que conozcas y que quieras compartir.</p>
      <ul>{supportPreparation.tips.map((tip,index)=><li key={index}>{tip}</li>)}</ul>
      <p className={styles.preparationCaution}>{supportPreparation.caution}</p>
    </aside>}
    {summary&&!resolved&&privacyWarnings.length>0&&<div className={styles.privacyNotice} role="alert">
      <strong>Antes de compartir tu consulta</strong>
      <p>Detecté información que podría ser confidencial. Por seguridad, Nara no la copiará a un ticket.</p>
      <ul>{privacyWarnings.map((warning,index)=><li key={index}>{warning}</li>)}</ul>
      <p>Usa «Corregir» para quitar datos de la consulta inicial o desmarca cualquier detalle que no quieras compartir. También puedes abrir un ticket vacío.</p>
    </div>}
    {summary&&!resolved&&<p className={styles.handoffNotice}>
      <strong>Antes de continuar:</strong> se copiarán al formulario tu consulta y {sharedSummary?.details.length??0} detalles seleccionados.
      Podrás corregirlos allí; el ticket no se crea hasta que confirmes «Crear ticket».
    </p>}
    {handoffError&&!resolved&&<div className={styles.handoffError} role="alert">
      <p>{handoffError}</p>
      <Link prefetch={false} href="/help/tickets" onClick={clearPendingDraft}>Abrir formulario sin resumen</Link>
    </div>}
    {turns.length>0&&<div className={styles.actions}>
      {!resolved&&!statusQuestion&&<button type="button" className={styles.restart} onClick={()=>{setResolved(true);setQuestion('');setHandoffError(null);clearPendingDraft()}}>Mi duda quedó resuelta</button>}
      {!resolved&&!statusQuestion&&(userId?(privacyWarnings.length>0?
        <Link prefetch={false} href="/help/tickets" className={styles.ticket} onClick={clearPendingDraft}>Abrir ticket vacío, sin copiar el chat</Link>:
        <button type="button" className={styles.ticket} onClick={prepareTicket}>
          {NARA_PREPARE_BUTTON_LABEL}
        </button>):<Link prefetch={false} href="/login?next=%2Fhelp%2Ftickets" className={styles.ticket}>
        Iniciar sesión para abrir ticket
      </Link>)}
      <button type="button" className={styles.restart} onClick={()=>{
        setTurns([]);setQuestion('');setResolved(false);setFaqHelpful(null);
        setTicketNumber('');setTicketLookupError('');setHandoffError(null);setExcludedDetails([]);setInputWasBlocked(false);
        clearPendingDraft()
      }}>Nueva consulta</button>
    </div>}
    <form onSubmit={ask} className={styles.form}>
      <label htmlFor="nara-question" className={styles.label}>
        {statusQuestion?'Consulta de estado completada: puedes actualizar los estados o iniciar otra consulta.':latest?.question??'¿Qué te gustaría resolver?'}
      </label>
      <div className={styles.inputRow}>
        <input ref={questionInput} id="nara-question" className={styles.input} type="text" value={question} maxLength={280}
          onChange={event=>{setQuestion(event.target.value);setInputWasBlocked(false)}} autoComplete="off" required
          aria-describedby="nara-question-help"
          aria-invalid={Boolean(inputAssessment.warning)}
          aria-errormessage={inputAssessment.warning?'nara-input-warning':undefined}
          placeholder={resolved||statusQuestion?'Inicia una nueva consulta':completed?'Prepara tu ticket o inicia otra consulta':'Escribe aquí tu respuesta'}
          disabled={completed} />
        <button type="submit" className={styles.submit} disabled={completed||!question.trim()}>Enviar</button>
      </div>
      <p id="nara-question-help" className={styles.questionHelp}>
        Máximo 280 caracteres. Evita contraseñas, códigos y datos confidenciales.
      </p>
      {inputAssessment.warning&&!completed&&<div id="nara-input-warning"
        className={styles.inputPrivacyWarning} role={inputWasBlocked?'alert':'status'}>
        <p>{inputAssessment.warning}</p>
        <p>No se ha añadido este mensaje a la conversación.</p>
        <button type="button" onClick={()=>{setQuestion('');setInputWasBlocked(false);questionInput.current?.focus()}}>
          Limpiar solo este mensaje
        </button>
      </div>}
    </form>
    <div className={styles.bottom}>
      <span>Conversación temporal: al salir se pierde. No compartas contraseñas ni datos confidenciales. Puedes cerrar una consulta sin abrir tickets; Nara 0.2 no modifica tu cuenta automáticamente.</span>
      <Link prefetch={false} href="/help/tickets">Mis tickets</Link>
    </div>
  </section></LocalizedClient>;
}
