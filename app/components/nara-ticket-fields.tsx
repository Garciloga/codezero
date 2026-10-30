'use client';
import {useEffect,useRef,useState} from 'react';
import {takeNaraTicketDraft} from '../../lib/nara-draft-consumer.mjs';
import {isNaraDraftHandoff} from '../../lib/nara-draft-intent.mjs';
import {getNaraTicketFormClassification} from '../../lib/nara-ticket-classification.mjs';

const categories=[
  {id:'cuenta',label:'Cuenta y acceso'},{id:'aprendizaje',label:'Aprendizaje y progreso'},
  {id:'facturacion',label:'Planes y facturación'},{id:'tutor_ia',label:'Tutor IA'},
  {id:'certificado',label:'Certificado'},{id:'privacidad',label:'Privacidad y datos'},
  {id:'tecnico',label:'Problema técnico'},{id:'otro',label:'Otro'}
];
export default function NaraTicketFields({userId,modules}:{userId:string;modules:ReadonlyArray<Readonly<{id:string;label:string}>>}) {
  const [subject,setSubject]=useState('');
  const [description,setDescription]=useState('');
  const [category,setCategory]=useState('');
  const [module,setModule]=useState('');
  const [prefilled,setPrefilled]=useState(false);
  const [draftUnavailable,setDraftUnavailable]=useState(false);
  // React StrictMode and rerenders may repeat mount effects. A handoff must be
  // inspected only once per form instance; subsequent runs must not mistake
  // the deliberately consumed draft for a missing one.
  // TicketsPage keys this component by authenticated userId.
  const handoffAttempted=useRef(false);
  useEffect(()=>{
    if(handoffAttempted.current)return;
    handoffAttempted.current=true;
    const requested=isNaraDraftHandoff(window.location.hash);
    let outcome:ReturnType<typeof takeNaraTicketDraft>|null=null;
    try{
      // Browser storage is optional; only an explicit one-time handoff may fill.
      outcome=takeNaraTicketDraft(sessionStorage,window.location.hash,userId);
    }catch{
      // Some browsers deny access to sessionStorage itself.
    }
    if(requested){
      // Clear the one-time navigation marker; preserve Next.js history state.
      try{
        window.history.replaceState(window.history.state,'',window.location.pathname+window.location.search);
      }catch{
        // History restrictions must not prevent using the standard support form.
      }
    }
    if(!outcome||outcome.status==='unavailable'){
      if(requested)setDraftUnavailable(true);
      return;
    }
    const draft=outcome.draft;
    if(!draft)return;
    setSubject(draft.subject);
    setDescription(draft.description);
    const selection=getNaraTicketFormClassification(draft,modules);
    setCategory(selection.category);
    setModule(selection.module);
    setPrefilled(true);
  },[userId,modules]);
  const inputStyle={padding:11,borderRadius:10,border:'1px solid #d8dee8',maxWidth:'100%'};
  return <>
    {draftUnavailable&&<p role="alert" className="muted">No se pudo recuperar el borrador de Nara. Puede haber caducado o el navegador pudo bloquearlo. Puedes completar el formulario manualmente; no se ha creado ningún ticket.</p>}
    {prefilled&&<p role="status" className="muted">Nara preparó este borrador. Revisa y edita los campos; selecciona la categoría o módulo que falten antes de enviar el ticket.</p>}
    <label htmlFor="ticket-subject"><b>Asunto</b></label>
    <input id="ticket-subject" name="subject" minLength={3} maxLength={180} required
      value={subject} onChange={e=>setSubject(e.target.value)} style={inputStyle}/>
    <label htmlFor="ticket-category"><b>Categoría</b></label>
    <select id="ticket-category" name="category" value={category} onChange={e=>setCategory(e.target.value)} required style={inputStyle} aria-describedby="ticket-category-help">
      <option value="" disabled>Selecciona la categoría del problema</option>
      {categories.map(item=><option key={item.id} value={item.id}>{item.label}</option>)}
    </select>
    <p id="ticket-category-help" className="muted" style={{fontSize:12}}>Confirma la categoría antes de enviar. Si Nara no pudo identificarla, permanece sin seleccionar.</p>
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
