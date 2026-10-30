'use client';
import {useEffect,useState} from 'react';
import {NARA_TICKET_DRAFT_KEY,parseNaraTicketDraft} from '../../lib/nara-ticket-draft.mjs';
import {isNaraDraftHandoff} from '../../lib/nara-draft-intent.mjs';

const categories=[
  {id:'cuenta',label:'Cuenta y acceso'},{id:'aprendizaje',label:'Aprendizaje y progreso'},
  {id:'facturacion',label:'Planes y facturación'},{id:'tutor_ia',label:'Tutor IA'},
  {id:'certificado',label:'Certificado'},{id:'privacidad',label:'Privacidad y datos'},
  {id:'tecnico',label:'Problema técnico'},{id:'otro',label:'Otro'}
];
export default function NaraTicketFields({userId,modules}:{userId:string;modules:ReadonlyArray<Readonly<{id:string;label:string}>>}) {
  const [subject,setSubject]=useState('');
  const [description,setDescription]=useState('');
  const [category,setCategory]=useState('tecnico');
  const [module,setModule]=useState('');
  const [prefilled,setPrefilled]=useState(false);
  useEffect(()=>{
    try{
      // A normal link to support must never silently reuse an older Nara draft.
      // The fragment is an explicit navigation marker, not an authentication token.
      if(!isNaraDraftHandoff(window.location.hash)){
        sessionStorage.removeItem(NARA_TICKET_DRAFT_KEY);
        return;
      }
      const raw=sessionStorage.getItem(NARA_TICKET_DRAFT_KEY);
      if(!raw)return;
      sessionStorage.removeItem(NARA_TICKET_DRAFT_KEY);
      const draft=parseNaraTicketDraft(raw, userId);
      if(!draft)return;
      setSubject(draft.subject);
      setDescription(draft.description);
      if(draft.category&&categories.some(item=>item.id===draft.category))setCategory(draft.category);
      if(draft.affectedModule&&modules.some(item=>item.id===draft.affectedModule))setModule(draft.affectedModule);
      setPrefilled(true);
    }catch{
      // A malformed draft cannot block the standard form.
    }
  },[userId,modules]);
  const inputStyle={padding:11,borderRadius:10,border:'1px solid #d8dee8',maxWidth:'100%'};
  return <>
    {prefilled&&<p role="status" className="muted">Nara preparó este borrador y sugirió una clasificación. Revísalo y edítalo antes de enviar el ticket.</p>}
    <label htmlFor="ticket-subject"><b>Asunto</b></label>
    <input id="ticket-subject" name="subject" minLength={3} maxLength={180} required
      value={subject} onChange={e=>setSubject(e.target.value)} style={inputStyle}/>
    <label htmlFor="ticket-category"><b>Categoría</b></label>
    <select id="ticket-category" name="category" value={category} onChange={e=>setCategory(e.target.value)} style={inputStyle}>
      {categories.map(item=><option key={item.id} value={item.id}>{item.label}</option>)}
    </select>
    <label htmlFor="ticket-module"><b>¿Qué módulo presenta el problema?</b></label>
    <select id="ticket-module" name="affected_module" required value={module} onChange={e=>setModule(e.target.value)} style={inputStyle}>
      <option value="" disabled>Selecciona el módulo afectado</option>
      {modules.map(item=><option key={item.id} value={item.id}>{item.label}</option>)}
    </select>
    <label htmlFor="ticket-description"><b>¿Qué pasó? Describe el problema</b></label>
    <textarea id="ticket-description" name="description" rows={8} minLength={10} maxLength={8000} required
      value={description} onChange={e=>setDescription(e.target.value)}
      placeholder="Qué intentabas hacer, qué ocurrió y qué esperabas que ocurriera." style={inputStyle}/>
  </>;
}
