'use client';
import {useEffect,useRef,useState,type FormEvent} from 'react';
import {commercialFeedback,type CommercialDiagnostics} from '../../../lib/harkat/commercial-send-feedback.mjs';
import { Button } from '../../ui/button';

type Props={requestId:string;requestDay:string;ready:boolean;blockedCode?:string;initialCode?:string;initialDiagnostics?:CommercialDiagnostics};
export default function CommercialNextForm({requestId,requestDay,ready,blockedCode,initialCode,initialDiagnostics}:Props){
 const [token,setToken]=useState({id:requestId,day:requestDay});
 const [pending,setPending]=useState(false);const inFlight=useRef(false);
 const staleDataResult=ready&&['commercial_no_contacts','commercial_no_consent','commercial_language_missing','commercial_no_spanish','commercial_blocked','commercial_none','commercial_disabled'].includes(initialCode??'');
 const [code,setCode]=useState(staleDataResult?'':initialCode||blockedCode||'');
 const [diagnostic,setDiagnostic]=useState(initialDiagnostics);
 const [campaign,setCampaign]=useState<string|null>(null);
 const [unconfirmed,setUnconfirmed]=useState(false);
 const statusRef=useRef<HTMLDivElement>(null);const submitted=useRef(false);
 const outcomeBlocked=['commercial_no_contacts','commercial_no_consent','commercial_language_missing','commercial_no_spanish','commercial_blocked','commercial_none','commercial_disabled','commercial_rate_limited'].includes(code);
 useEffect(()=>{
  if(submitted.current&&code&&!pending){statusRef.current?.scrollIntoView({block:'nearest',behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});submitted.current=false;}
 },[code,pending]);
 const feedback=code?commercialFeedback(code):null;
 async function submit(event:FormEvent<HTMLFormElement>){
  event.preventDefault();if(inFlight.current||!ready||unconfirmed||outcomeBlocked)return;
  inFlight.current=true;submitted.current=true;setPending(true);setCode('');setCampaign(null);
  const form=new FormData(event.currentTarget);
  try{
   const response=await fetch('/api/admin/crm/comunicaciones/template',{method:'POST',headers:{Accept:'application/json'},body:form,credentials:'same-origin'});
   if(response.status===403||response.status===404){setCode('commercial_session_required');setUnconfirmed(true);return;}
   const data=await response.json();
   if(typeof data.code!=='string'||commercialFeedback(data.code).code!==data.code||typeof data.nextRequestId!=='string'||typeof data.requestDay!=='string')throw Error('UNCONFIRMED');
   setCode(data.code);setToken({id:data.nextRequestId,day:data.requestDay});
   if(data.diagnostic&&typeof data.diagnostic.contacts==='number')setDiagnostic(data.diagnostic);
   if(typeof data.campaignId==='string'&&/^[a-f0-9-]{36}$/i.test(data.campaignId))setCampaign(data.campaignId);
   if(data.code==='commercial_uncertain'||data.code==='commercial_repeated')setUnconfirmed(true);
  }catch{
   // A lost response may conceal a completed send. Keep its token and never auto-retry.
   setCode('commercial_response_unconfirmed');setUnconfirmed(true);
  }finally{inFlight.current=false;setPending(false);}
 }
 return <section className="crm-card" id="envio-comercial" aria-busy={pending}>
  <h2>Enviar presentación con dossier</h2>
  <p>Un clic selecciona un prospecto y un contacto habilitados. Envía la presentación aprobada con siete imágenes y el dossier PDF, uno por clic.</p>
  {diagnostic&&<dl className="crm-dl" aria-label="Comprobación de destinatarios">
   <div><dt>Correos únicos revisados</dt><dd>{diagnostic.contacts}</dd></div>
   <div><dt>Sin permiso registrado</dt><dd>{diagnostic.missingConsent}</dd></div>
   <div><dt>Empresas con país e idioma</dt><dd>{diagnostic.companiesWithLanguage??'N/D'}</dd></div>
  </dl>}
  <div ref={statusRef} role="status" aria-live="polite" aria-atomic="true" style={{scrollMarginTop:96}}>
   {pending?<p>Comprobando destinatario y resultado del envío…</p>:feedback?<p><strong>{feedback.message}</strong></p>:<p>Hay un contacto habilitado. El correo se enviará al pulsar el botón.</p>}
   {blockedCode&&blockedCode!==code&&!pending&&<p>{commercialFeedback(blockedCode).message}</p>}
   {campaign&&<p><a className="btn secondary" href={'/admin/crm/comunicaciones/'+campaign}>Ver destinatario y estado del envío</a></p>}
  </div>
  <form action="/api/admin/crm/comunicaciones/template" method="post" onSubmit={submit}>
   <input type="hidden" name="action" value="send_next"/>
   <input type="hidden" name="request_id" value={token.id}/>
   <input type="hidden" name="request_day" value={token.day}/>
   <Button type="submit" disabled={!ready||pending||unconfirmed||outcomeBlocked} loading={pending} loadingText="Comprobando y enviando…">Enviar al siguiente prospecto</Button>
  </form>
  <nav className="crm-links" aria-label="Preparar destinatarios y revisar envíos">
   <a href="/admin/crm/comunicaciones/preferencias">Registrar permisos reales</a>
   <a href="/admin/crm/comunicaciones/idiomas">Confirmar país e idioma</a>
   <a href="/admin/nara-sales">Revisar contactos</a>
   <a href="/admin/crm/comunicaciones">Ver historial de envíos</a>
   <a href="/admin/crm?view=cuentas#envio-comercial">Volver a comprobar</a>
  </nav>
  <p className="crm-muted">Sin correo, permiso o idioma confirmado no se envía. No se reintentan solicitudes automáticamente; una aceptación todavía no confirma entrega ni respuesta.</p>
 </section>;
}
