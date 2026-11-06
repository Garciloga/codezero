'use client';
import {useState,type FormEvent} from 'react';
import Link from 'next/link';

export default function OrganicLeadForm({token,source,initialProduct='enterprise',initialRequestType='information'}:{token:string;source:string;initialProduct?:string;initialRequestType?:'demo'|'information'}){
 const [status,setStatus]=useState<'idle'|'sending'|'success'|'error'>('idle');
 const [message,setMessage]=useState('');
 async function submit(event:FormEvent<HTMLFormElement>){
  event.preventDefault();
  if(status==='sending')return;
  setStatus('sending');setMessage('');
  try{
   const response=await fetch('/api/marketing/leads',{method:'POST',body:new FormData(event.currentTarget),credentials:'same-origin',cache:'no-store'});
   const body=await response.json() as {code?:string};
   if(response.ok&&body.code==='saved'){setStatus('success');return;}
   const detail=body.code==='expired'?'El formulario expiró. Actualiza la página para volver a intentarlo.':
    response.status===429?'Recibimos varias solicitudes. Intenta más tarde.':
    'No pudimos registrar tu solicitud. Prueba más tarde o utiliza el correo de contacto.';
   setMessage(detail);setStatus('error');
  }catch{setMessage('No se pudo conectar. Revisa tu conexión e inténtalo de nuevo.');setStatus('error');}
 }
 if(status==='success')return <div role="status" className="organic-lead-success">
  <h3>Solicitud recibida</h3><p>Gracias por tu interés. Registramos tu solicitud comercial. Si elegiste recibir novedades, necesitarás confirmar tu correo mediante un enlace que solo se envía cuando ese servicio está habilitado. No se ha realizado ningún cobro ni contratado un servicio.</p>
  <Link href="/planes" className="btn secondary">Conocer planes</Link>
 </div>;
 return <form className="organic-lead-form" action="/api/marketing/leads" method="post" onSubmit={submit}>
  <input type="hidden" name="token" value={token}/>
  <input type="hidden" name="source" value={source}/>
  <input type="hidden" name="consentVersion" value="garciloga-public-interest-2026-11-06"/>
  <div className="organic-lead-trap" aria-hidden="true"><label>Deja este campo vacío <input name="website" tabIndex={-1} autoComplete="off"/></label></div>
  <div className="organic-lead-grid">
   <label>Tu nombre <input required minLength={2} maxLength={120} name="name" autoComplete="name" placeholder="Nombre completo"/></label>
   <label>Correo de trabajo <input required type="email" maxLength={200} name="email" autoComplete="email" placeholder="nombre@empresa.com"/></label>
   <label>Empresa <input required minLength={2} maxLength={160} name="company" autoComplete="organization" placeholder="Nombre de la empresa"/></label>
   <label>Tamaño del equipo <select name="seats" required defaultValue="unknown">
    <option value="unknown">Prefiero no indicarlo</option><option value="1-4">1–4 personas</option>
    <option value="5-10">5–10 personas</option><option value="11-30">11–30 personas</option>
    <option value="31-100">31–100 personas</option><option value="101+">Más de 100</option>
   </select></label>
  </div>
  <label>¿Qué te interesa conocer? <select name="product" required defaultValue={initialProduct}>
   <option value="enterprise">Suite empresarial modular</option>
   <option value="workforce">Asistencias y control de tiempo</option>
   <option value="time_off">Vacaciones y ausencias</option>
   <option value="development">Capacitación y desarrollo de equipos</option>
   <option value="prisma">PRISMA · decisiones y escenarios</option>
   <option value="talent">Garciloga Talent</option>
   <option value="general">Quiero orientación</option>
  </select></label>
  <div className="organic-lead-grid" aria-label="Tipo de atención solicitada">
   <label>¿Qué necesitas? <select name="requestType" required defaultValue={initialRequestType}>
    <option value="information">Recibir información de Garciloga</option>
    <option value="demo">Solicitar una demostración</option>
   </select></label>
   <label>¿Cuándo te gustaría recibir respuesta? <select name="contactHorizon" required defaultValue="flexible">
    <option value="flexible">No tengo prisa</option>
    <option value="soon">Lo antes posible</option>
    <option value="this_month">Durante este mes</option>
   </select></label>
  </div>
  <p className="muted">La preferencia nos ayuda a organizar solicitudes; no establece una cita ni garantiza un horario de respuesta.</p>
  <label className="organic-lead-consent"><input type="checkbox" required name="consent" value="yes"/>
   Autorizo el uso de estos datos para atender esta solicitud, conforme al <Link href="/privacy">Aviso de privacidad</Link>.</label>
  <label className="organic-lead-consent"><input type="checkbox" name="marketing" value="yes"/>
   Opcional: deseo recibir comunicaciones comerciales y novedades de Garciloga. Necesitaré confirmar mi correo para autorizar su envío.</label>
  {message?<p role="alert" className="organic-lead-error">{message}</p>:null}
  <button className="btn accent" type="submit" disabled={status==='sending'}>
   {status==='sending'?'Registrando…':'Solicitar información o una demostración'}
  </button>
  <p className="muted">Sin compromiso de compra. Puedes revisar los planes mientras se procesa tu solicitud; no garantizamos un plazo de respuesta.</p>
 </form>;
}
