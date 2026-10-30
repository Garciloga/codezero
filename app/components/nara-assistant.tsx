'use client';

import {useMemo, useState, type FormEvent} from 'react';
import Link from 'next/link';
import {type NaraFaq} from '../../lib/nara-guidance.mjs';
import {getNaraConversationTurn,NARA_MAX_TURNS} from '../../lib/nara-dialogue.mjs';
import {createNaraTicketDraft,NARA_TICKET_DRAFT_KEY} from '../../lib/nara-ticket-draft.mjs';
import styles from './nara-assistant.module.css';

type Props = {faqs: NaraFaq[];userId: string|null};

export default function NaraAssistant({faqs,userId}:Props){
  const [question,setQuestion]=useState('');
  const [turns,setTurns]=useState<string[]>([]);
  const [resolved,setResolved]=useState(false);
  const replies=useMemo(()=>turns.map((_,index)=>getNaraConversationTurn(turns.slice(0,index+1),faqs)),[turns,faqs]);
  const latest=replies.at(-1)??null;
  const completed=resolved||turns.length>=NARA_MAX_TURNS;
  function ask(event:FormEvent<HTMLFormElement>){
    event.preventDefault();
    const next=question.trim().slice(0,280);
    if(!next || turns.length>=NARA_MAX_TURNS)return;
    setTurns(old=>old.length>=NARA_MAX_TURNS?old:[...old,next]);
    setQuestion('');
  }
  function prepareTicket(){
    if(!userId||turns.length===0)return;
    const routing=latest?.routing??null;
    try{
      const draft=createNaraTicketDraft(userId,turns[0],Date.now(),{
        details:turns.slice(1),
        category:routing?.category??null,
        affectedModule:routing?.affectedModule??null
      });
      if(draft)sessionStorage.setItem(NARA_TICKET_DRAFT_KEY,draft);
    }catch{
      // The regular ticket form remains available without optional draft data.
    }
  }
  return <section id="nara" className={styles.panel} aria-labelledby="nara-title">
    <header className={styles.hero}>
      <div className={styles.brand} aria-hidden="true">N</div>
      <div>
        <div className={styles.eyebrow}>GARCILOGA CARE · VERSIÓN 0.2</div>
        <h2 id="nara-title" className={styles.title}>Nara <span className={styles.status}>● Guía disponible</span></h2>
        <p className={styles.subtitle}>Conversación guiada · sin IA generativa por ahora</p>
      </div>
    </header>
    <div className={styles.conversation} role="log" aria-live="polite" aria-label="Conversación con Nara" aria-relevant="additions text">
      <div className={styles.assistantMessage}>
        <strong>¡Hola! Soy Nara. 💚</strong>
        <p>Cuéntame qué necesitas. Podemos conversar paso a paso y, si no encontramos una solución, preparar un ticket para el equipo de soporte.</p>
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
                <small>Fuente: Centro de ayuda · {faq.category}</small>
              </article>)}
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
    {turns.length>0&&<div className={styles.actions}>
      {!resolved&&<button type="button" className={styles.restart} onClick={()=>{setResolved(true);setQuestion('');try{sessionStorage.removeItem(NARA_TICKET_DRAFT_KEY)}catch{}}}>Mi duda quedó resuelta</button>}
      {!resolved&&(userId?<Link prefetch={false} href="/help/tickets" className={styles.ticket} onClick={prepareTicket}>
        Preparar ticket con mi consulta
      </Link>:<Link prefetch={false} href="/login?next=%2Fhelp%2Ftickets" className={styles.ticket}>
        Iniciar sesión para abrir ticket
      </Link>)}
      <button type="button" className={styles.restart} onClick={()=>{
        setTurns([]);setQuestion('');setResolved(false);
        try{sessionStorage.removeItem(NARA_TICKET_DRAFT_KEY)}catch{}
      }}>Nueva consulta</button>
    </div>}
    <form onSubmit={ask} className={styles.form}>
      <label htmlFor="nara-question" className={styles.label}>
        {latest?.question??'¿Qué te gustaría resolver?'}
      </label>
      <div className={styles.inputRow}>
        <input id="nara-question" className={styles.input} type="text" value={question} maxLength={280}
          onChange={event=>setQuestion(event.target.value)} autoComplete="off" required
          placeholder={resolved?'Inicia una nueva consulta':completed?'Prepara tu ticket o inicia otra consulta':'Escribe aquí tu respuesta'}
          disabled={completed} />
        <button type="submit" className={styles.submit} disabled={completed||!question.trim()}>Enviar</button>
      </div>
    </form>
    <div className={styles.bottom}>
      <span>Conversación temporal: al salir se pierde. No compartas contraseñas ni datos confidenciales. Puedes cerrar una consulta sin abrir tickets; Nara 0.2 no modifica tu cuenta automáticamente.</span>
      <Link prefetch={false} href="/help/tickets">Mis tickets</Link>
    </div>
  </section>;
}
