import Link from 'next/link';
import {notFound,redirect} from 'next/navigation';
import {ClipboardCheck,HeartHandshake,ShieldCheck} from 'lucide-react';
import '../../admin/crm/crm-premium.css';
import '../../admin/crm/crm-owner-premium.css';
import '../../admin/crm/crm-pro.css';
import LocalizedContent from '../../components/localization/server';
import {getServerUser} from '../../../lib/supabase-server';
import {companyContext} from '../../../lib/company-server';
import {supportSession} from '../../../lib/support-session';
import {createAdminSupabase} from '../../../lib/admin';

export const dynamic='force-dynamic';
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const notice='2026-11-customer-pulse-v1';
const quarterStart=()=>{
 const parts=new Intl.DateTimeFormat('en-US',{
  timeZone:'America/Mexico_City',year:'numeric',month:'2-digit',
 }).formatToParts(new Date());
 const year=parts.find(p=>p.type==='year')?.value??'1970';
 const month=Number(parts.find(p=>p.type==='month')?.value??1);
 return year+'-'+String(1+3*Math.floor((month-1)/3)).padStart(2,'0')+'-01';
};
const date=(v:string)=>new Intl.DateTimeFormat('es-MX',{
 timeZone:'America/Mexico_City',day:'numeric',month:'long',year:'numeric',
}).format(new Date(v));

export default async function CustomerFeedback({
 params,searchParams,
}:{
 params:Promise<{organizationId:string}>;searchParams:Promise<{result?:string}>;
}){
 const {organizationId}=await params;
 if(!uuid.test(organizationId))notFound();
 const {data:{user}}=await getServerUser();
 if(!user)redirect('/login');
 if(await supportSession())notFound();
 const ctx=await companyContext(organizationId);
 if(!ctx||ctx.user.id!==user.id)notFound();
 const {result}=await searchParams;
 const {data:past,error}=await createAdminSupabase()
  .from('crm_customer_pulse_responses').select('submitted_at')
  .eq('organization_id',organizationId).eq('user_id',user.id)
  .eq('period_start',quarterStart()).maybeSingle();
 if(error)throw Error('CUSTOMER_FEEDBACK_UNAVAILABLE');
 return <LocalizedContent><main className="wrap crm-x crm-owner-ui">
  <header className="crm-head crm-head-pro">
   <div className="gx-heading">
    <p className="gx-eyebrow">Garciloga · Experiencia del cliente</p>
    <h1>Tu opinión sobre Garciloga</h1>
    <p className="crm-sub">Encuesta voluntaria para miembros de <strong translate="no">{ctx.company.name}</strong>. Tus respuestas ayudan a mejorar la experiencia y el acompañamiento.</p>
   </div>
   <Link className="btn secondary" href="/">Volver a Garciloga</Link>
  </header>
  {result==='sent'&&<p className="crm-flash ok" role="status">Tu opinión se registró correctamente. Gracias por compartirla.</p>}
  {result==='withdrawn'&&<p className="crm-flash ok" role="status">Se procesó la retirada de tu respuesta de este trimestre.</p>}
  {result==='already'&&<p className="crm-flash bad" role="status">Ya existe una respuesta para este trimestre. Puedes retirarla si lo deseas.</p>}
  {result==='failed'&&<p className="crm-flash bad" role="alert">No se pudo realizar la operación. Intenta de nuevo o contacta a Soporte.</p>}
  <section className="crm-card">
   <div className="crm-section-title"><HeartHandshake size={20} aria-hidden="true"/><h2>Evaluación trimestral de experiencia</h2></div>
   {past?<div>
    <p>Ya compartiste tu opinión este trimestre, el {date(past.submitted_at)}. Solo se admite una respuesta por persona y trimestre.</p>
    <form action="/api/customer-feedback" method="post" className="crm-form">
     <input type="hidden" name="organization_id" value={organizationId}/>
     <input type="hidden" name="action" value="withdraw"/>
     <button className="btn secondary" type="submit">Retirar mi respuesta de este trimestre</button>
    </form>
   </div>:<form action="/api/customer-feedback" method="post" className="crm-form">
    <input type="hidden" name="organization_id" value={organizationId}/>
    <input type="hidden" name="action" value="submit"/>
    <input type="hidden" name="notice_version" value={notice}/>
    <label>¿Qué tan satisfecho estás con Garciloga?
     <select name="csat" required defaultValue="">
      <option value="" disabled>Selecciona del 1 al 5</option>
      <option value="1">1 — Muy insatisfecho</option>
      <option value="2">2 — Insatisfecho</option>
      <option value="3">3 — Ni satisfecho ni insatisfecho</option>
      <option value="4">4 — Satisfecho</option>
      <option value="5">5 — Muy satisfecho</option>
     </select>
    </label>
    <label>¿Qué tan probable es que recomiendes Garciloga? (0 a 10)
     <select name="nps" required defaultValue="">
      <option value="" disabled>Selecciona del 0 al 10</option>
      {Array.from({length:11},(_,n)=><option key={n} value={n}>{n}</option>)}
     </select>
    </label>
    <label><input name="consent" type="checkbox" value="yes" required/> Acepto voluntariamente registrar mis dos calificaciones para análisis agregado de mejora del servicio.</label>
    <button className="btn" type="submit">Enviar mi opinión</button>
   </form>}
  </section>
  <section className="crm-card">
   <div className="crm-section-title"><ShieldCheck size={20} aria-hidden="true"/><h2>Privacidad y uso de respuestas</h2></div>
   <p>La encuesta no solicita comentarios libres, datos médicos ni información de contacto adicional. El registro incluye tus calificaciones, tu usuario, la empresa seleccionada, la fecha y tu aceptación.</p>
   <p>En la ficha de Customer Success solo se mostrarán promedios agregados cuando respondan al menos tres personas de la misma empresa durante el trimestre. No se comparten calificaciones individuales con los contactos de la empresa.</p>
   <p>La participación es opcional, no afecta tu acceso a Garciloga y puedes retirar tu respuesta del trimestre. Si tu acceso a la empresa termina, puedes gestionar solicitudes de privacidad mediante Soporte.</p>
   <p className="crm-muted">Aviso de esta encuesta: {notice}. El resultado no genera comunicaciones automáticas ni cambios de suscripción.</p>
  </section>
  <p className="crm-muted"><ClipboardCheck size={16} aria-hidden="true"/> Encuesta de satisfacción CSAT y recomendación NPS · trimestre actual · México</p>
 </main></LocalizedContent>;
}
