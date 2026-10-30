'use client';

import {useMemo, useState, type FormEvent} from 'react';
import Link from 'next/link';
import {rankNaraFaqs, type NaraFaq} from '../../lib/nara-guidance.mjs';
import {createNaraTicketDraft, NARA_TICKET_DRAFT_KEY} from '../../lib/nara-ticket-draft.mjs';
import styles from './nara-assistant.module.css';

type Props = {faqs: NaraFaq[]; userId: string | null};

export default function NaraAssistant({faqs, userId}: Props) {
  const [question, setQuestion] = useState('');
  const [submitted, setSubmitted] = useState('');
  const [asked, setAsked] = useState(false);
  const matches = useMemo(() => rankNaraFaqs(faqs, submitted), [faqs, submitted]);

  function ask(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const clean = question.trim().slice(0, 280);
    if (!clean) return;
    setSubmitted(clean);
    setAsked(true);
  }

  function prepareTicket() {
    if (!userId || !submitted) return;
    try {
      const draft = createNaraTicketDraft(userId, submitted);
      if (draft) sessionStorage.setItem(NARA_TICKET_DRAFT_KEY, draft);
    } catch {
      // Ticket creation still works without optional draft storage.
    }
  }

  return (
    <section id="nara" className={styles.panel} aria-labelledby="nara-title">
      <header className={styles.hero}>
        <div className={styles.brand} aria-hidden="true">N</div>
        <div>
          <div className={styles.eyebrow}>GARCILOGA CARE · VERSIÓN 0.1</div>
          <h2 id="nara-title" className={styles.title}>Nara <span className={styles.status}>● Guía disponible</span></h2>
          <p className={styles.subtitle}>Asistente guiada de soporte · sin IA generativa por ahora</p>
        </div>
      </header>

      <div className={styles.conversation} aria-live="polite" aria-relevant="additions text">
        <div className={styles.assistantMessage}>
          <strong>¡Hola! Soy Nara. 💚</strong>
          <p>Voy a ayudarte a encontrar información verificada de Garciloga. Si tu problema necesita atención especializada, podemos preparar un ticket para soporte.</p>
        </div>
        {asked && <div className={styles.userMessage}>{submitted}</div>}
        {asked && <div className={styles.assistantMessage}>
          {matches.length > 0 ? (
            <>
              <strong>Encontré esta información publicada:</strong>
              <article className={styles.article}>
                <strong>{matches[0].question}</strong>
                <p>{matches[0].answer}</p>
                <small>Fuente: Centro de ayuda · {matches[0].category}</small>
              </article>
              {matches.length > 1 && <div className={styles.alternatives}>
                <strong>También puede servirte:</strong>
                {matches.slice(1).map((faq, index) =>
                  <p key={index}><strong>{faq.question}</strong> — {faq.answer}</p>
                )}
              </div>}
              <p>¿Esto resolvió tu duda? Si no, podemos llevar el caso a soporte.</p>
            </>
          ) : (
            <>
              <strong>No encontré una respuesta verificada para esa consulta.</strong>
              <p>Prefiero no inventar una solución. Podemos preparar un ticket para que lo revise el equipo.</p>
            </>
          )}
          <div className={styles.actions}>
            {userId ? (
              <Link prefetch={false} href="/help/tickets" className={styles.ticket} onClick={prepareTicket}>
                Preparar ticket con mi consulta
              </Link>
            ) : (
              <Link prefetch={false} href="/login?next=%2Fhelp%2Ftickets" className={styles.ticket}>
                Iniciar sesión para abrir ticket
              </Link>
            )}
          </div>
        </div>}
      </div>

      <form onSubmit={ask} className={styles.form}>
        <label htmlFor="nara-question" className={styles.label}>¿Qué te gustaría resolver?</label>
        <div className={styles.inputRow}>
          <input id="nara-question" type="text" className={styles.input} value={question}
            onChange={event => setQuestion(event.target.value)} maxLength={280}
            placeholder="Ej. ¿Cómo recupero el acceso a mi cuenta?"
            autoComplete="off" required />
          <button type="submit" className={styles.submit} disabled={!question.trim()}>Consultar</button>
        </div>
      </form>
      <div className={styles.bottom}>
        <span>No compartas contraseñas, información financiera ni datos confidenciales. Nara 0.1 no realiza cambios en cuentas.</span>
        <Link prefetch={false} href="/help/tickets">Mis tickets</Link>
      </div>
    </section>
  );
}
