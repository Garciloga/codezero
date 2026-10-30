'use client';

import {useEffect, useState} from 'react';
import {NARA_TICKET_DRAFT_KEY, parseNaraTicketDraft} from '../../lib/nara-ticket-draft.mjs';

export default function NaraTicketFields({userId}:{userId:string}) {
  const [subject,setSubject] = useState('');
  const [description,setDescription] = useState('');
  const [prefilled,setPrefilled] = useState(false);

  useEffect(()=>{
    try {
      const raw = sessionStorage.getItem(NARA_TICKET_DRAFT_KEY);
      if (!raw) return;
      sessionStorage.removeItem(NARA_TICKET_DRAFT_KEY);
      const draft = parseNaraTicketDraft(raw, userId);
      if (!draft) return;
      setSubject(draft.subject);
      setDescription(draft.description);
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
