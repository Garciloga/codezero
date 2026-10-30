'use client';

import {useEffect, useState} from 'react';

const DRAFT_KEY = 'garciloga:nara-ticket-draft';
const MAX_AGE_MS = 20 * 60 * 1000;

export default function NaraTicketFields({userId}:{userId:string}) {
  const [subject,setSubject] = useState('');
  const [description,setDescription] = useState('');
  const [prefilled,setPrefilled] = useState(false);

  useEffect(()=>{
    try {
      const raw = sessionStorage.getItem(DRAFT_KEY);
      if (!raw) return;
      sessionStorage.removeItem(DRAFT_KEY);
      const draft: unknown = JSON.parse(raw);
      if (!draft || typeof draft !== 'object') return;
      const record = draft as {userId?:unknown;question?:unknown;createdAt?:unknown};
      if (record.userId !== userId || typeof record.question !== 'string' ||
          typeof record.createdAt !== 'number' || Date.now()-record.createdAt > MAX_AGE_MS ||
          record.createdAt > Date.now()) return;
      const question = record.question.trim().slice(0,280);
      if (!question) return;
      setSubject(('Consulta: ' + question).slice(0,180));
      setDescription('Solicito ayuda con esta consulta:\n\n' + question +
        '\n\nLa revisé con Nara 0.1 y necesito atención del equipo de soporte.');
      setPrefilled(true);
    } catch {
      // Never prevent the regular ticket form from being used.
    }
  },[userId]);

  return <>
    {prefilled && <p role="status" className="muted">Nara preparó este borrador. Revísalo y edítalo antes de enviar el ticket.</p>}
    <label htmlFor="ticket-subject"><b>Asunto</b></label>
    <input id="ticket-subject" name="subject" minLength={3} maxLength={180} required
      value={subject} onChange={event=>setSubject(event.target.value)}
      style={{padding:11,borderRadius:10,border:'1px solid #d8dee8'}} />
    <label htmlFor="ticket-description"><b>¿Qué pasó? Describe el problema</b></label>
    <textarea id="ticket-description" name="description" rows={8} minLength={10} maxLength={8000} required
      value={description} onChange={event=>setDescription(event.target.value)}
      placeholder="Qué intentabas hacer, qué ocurrió y qué esperabas que ocurriera."
      style={{padding:11,borderRadius:10,border:'1px solid #d8dee8'}} />
  </>;
}
