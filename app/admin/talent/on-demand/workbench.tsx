'use client';
import {useEffect,useState,type FormEvent} from 'react';
import styles from '../../../talent/on-demand/portal/portal.module.css';
import { DatePicker, Select, TextArea, TextField } from "../../../ui";
type Criterion={name:string;weight:number};
type Case={id:string;account_id:string;scorecard:Criterion[];position_title:string;service:string;openings:number;status:string;confidentiality:string;submitted_at:string;target_at:string|null;brief:Record<string,string>};
type Account={id:string;company_name:string;legal_name:string;contact_name:string;contact_email:string;contact_phone:string};
type Quote={id:string;request_id:string;model:string;state:string;percentage:number|null;amount_cents:number|null};
type Candidate={id:string;request_id:string;display_code:string;match_score:number|null;professional_summary:string;withdrawn_at:string|null};
type Placement={id:string;request_id:string;invoice_status:string;effective_start:string;salary_monthly_cents:number|null;fee_net_cents:number|null;fee_percentage:number|null;fee_currency:string|null};
type Interview={id:string;request_id:string;profile_id:string;provider:string;meeting_url:string;start_at:string;end_at:string;status:string};
type NetworkCandidate={id:string;name:string;skills:string[]};
type Invitation={id:string;request_id:string;candidate_id:string;status:string;invite_expires_at:string;consent_expires_at:string|null};
type Payment={request_id:string;purpose:string;stripe_mode:'test'|'live';status:string;net_cents:number;tax_cents:number|null;total_cents:number|null;currency:string;paid_at:string|null};
type EvaluationSummary={requestId:string;invited:number;authorized:number;responses:number;reviewed:number};
type Payload={requests:Case[];accounts:Account[];quotes:Quote[];profiles:Candidate[];placements:Placement[];interviews:Interview[];payments:Payment[];evaluationSummary:EvaluationSummary[]};
const empty:Payload={requests:[],accounts:[],quotes:[],profiles:[],placements:[],interviews:[],payments:[],evaluationSummary:[]};
const stages:Record<string,{value:string;label:string}[]> ={
 submitted:[{value:'reviewing',label:'Iniciar revisión'},{value:'canceled',label:'Cancelar'}],
 reviewing:[{value:'closed',label:'Cerrar sin contratación'},{value:'canceled',label:'Cancelar'}],
 accepted:[{value:'sourcing',label:'Comenzar búsqueda / evaluación'},{value:'closed',label:'Cerrar proceso'}],
 sourcing:[{value:'shortlist',label:'Marcar perfiles presentados'},{value:'closed',label:'Cerrar proceso'}],
 shortlist:[{value:'interviews',label:'Entrevistas en curso'},{value:'closed',label:'Cerrar proceso'}],
 interviews:[{value:'shortlist',label:'Regresar a revisión'},{value:'closed',label:'Cerrar proceso'}],
 hired:[{value:'closed',label:'Cerrar contratación'}],
};
export default function AdminTalentOnDemand(){
 const [data,setData]=useState<Payload>(empty),[busy,setBusy]=useState(false),[loading,setLoading]=useState(true),[error,setError]=useState(''),[done,setDone]=useState('');
 const [network,setNetwork]=useState<{candidates:NetworkCandidate[];invitations:Invitation[]}>({candidates:[],invitations:[]});
 const [invitationUrl,setInvitationUrl]=useState('');
 async function load(){
  const [r,s]=await Promise.all([
   fetch('/api/admin/talent/on-demand',{cache:'no-store'}),
   fetch('/api/admin/talent/on-demand/invitations',{cache:'no-store'})
  ]);
  const [body,invites]=await Promise.all([r.json(),s.json()]);
  if(!r.ok||!s.ok)throw Error(body.code||invites.code||'UNAVAILABLE');
  setData(body);setNetwork(invites);
 }
 useEffect(()=>{let active=true;Promise.all([
   fetch('/api/admin/talent/on-demand',{cache:'no-store'}),
   fetch('/api/admin/talent/on-demand/invitations',{cache:'no-store'})
  ]).then(async ([r,s])=>{
   const [body,invites]=await Promise.all([r.json(),s.json()]);
   if(!r.ok||!s.ok)throw Error();
   if(active){setData(body);setNetwork(invites);}
  }).catch(()=>{if(active)setError('No se pudo abrir la bandeja de Talent On Demand o verificar permisos de invitación.');})
   .finally(()=>{if(active)setLoading(false);});return()=>{active=false;};},[]);
 async function post(payload:Record<string,unknown>,message:string){
  if(busy)return;setBusy(true);setError('');setDone('');
  try{const r=await fetch('/api/admin/talent/on-demand',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});const body=await r.json();if(!r.ok)throw Error(body.code||'UNAVAILABLE');await load();setDone(message);}
  catch(e){setError('No fue posible completar la operación: '+(e instanceof Error?e.message:'UNAVAILABLE'));}
  finally{setBusy(false);}
 }
 function quote(event:FormEvent<HTMLFormElement>,item:Case){
  event.preventDefault();const f=new FormData(event.currentTarget);
  void post({action:'quote',requestId:item.id,percentage:Number(f.get('percentage')),amountCents:Math.round(Number(f.get('amount'))*100),deliveryDays:Number(f.get('deliveryDays')),minProfiles:Number(f.get('minProfiles')),maxProfiles:Number(f.get('maxProfiles')),guaranteeDays:Number(f.get('guaranteeDays')),specialTerms:String(f.get('specialTerms')||'')},'Se guardó la propuesta para revisión del cliente.');
 }
 function saveScorecard(event:FormEvent<HTMLFormElement>,item:Case){
  event.preventDefault();const f=new FormData(event.currentTarget),text=String(f.get('rubric')||'');
  const rubric=text.split('\n').filter(Boolean).map(line=>{const parts=line.split('|').map(x=>x.trim());return {name:parts[0],weight:Number(parts[1])};});
  void post({action:'scorecard',requestId:item.id,rubric},'Rúbrica de competencias registrada. Los pesos se aplicarán a todos los perfiles de esta vacante.');
 }
 async function invite(event:FormEvent<HTMLFormElement>,item:Case){
  event.preventDefault();const f=new FormData(event.currentTarget);
  if(busy)return;setBusy(true);setError('');setInvitationUrl('');setDone('');
  try{
   const response=await fetch('/api/admin/talent/on-demand/invitations',{method:'POST',
    headers:{'Content-Type':'application/json'},body:JSON.stringify({
     requestId:item.id,candidateId:String(f.get('candidateId')||'')
    })});
   const info=await response.json();if(!response.ok)throw Error(info.code||'UNAVAILABLE');
   setInvitationUrl(info.privateUrl);await load();
   setDone('Invitación creada. Envía el enlace solamente a la persona candidata correspondiente.');
  }catch(e){setError('No se generó el consentimiento privado: '+(e instanceof Error?e.message:'UNAVAILABLE'));}
  finally{setBusy(false);}
 }
 function present(event:FormEvent<HTMLFormElement>,item:Case){
  event.preventDefault();const f=new FormData(event.currentTarget);
  void post({action:'present',requestId:item.id,displayCode:String(f.get('displayCode')||''),summary:String(f.get('summary')||''),ratings:item.scorecard.map((c,i)=>({name:c.name,score:Number(f.get('grade-'+i)),evidence:String(f.get('evidence-'+i)||'')})),invitationId:String(f.get('invitationId')||'')},'Perfil presentado al cliente.');
 }
 function scheduleInterview(event:FormEvent<HTMLFormElement>,item:Case){
  event.preventDefault();const f=new FormData(event.currentTarget);
  const start=new Date(String(f.get('startAt'))),end=new Date(String(f.get('endAt')));
  if(!Number.isFinite(start.getTime())||!Number.isFinite(end.getTime())){setError('Especifica una fecha y hora válida.');return;}
  void post({action:'schedule_interview',requestId:item.id,profileId:String(f.get('profileId')||''),
   provider:String(f.get('provider')||''),meetingUrl:String(f.get('meetingUrl')||''),
   startAt:start.toISOString(),endAt:end.toISOString(),note:String(f.get('note')||'')},
   'Entrevista agendada en el portal privado. El cliente podrá consultar el enlace.');
 }
 function hire(event:FormEvent<HTMLFormElement>,item:Case){
  event.preventDefault();const f=new FormData(event.currentTarget);
  void post({action:'hire',requestId:item.id,profileId:String(f.get('profileId')),startDate:String(f.get('startDate')),monthlyGross:String(f.get('monthlyGross')||''),hireEvidence:String(f.get('hireEvidence')||''),hireVerified:f.get('hireVerified')==='on'},'Contratación registrada para revisión de facturación. Aún no se generó ningún cargo.');
 }
 return <main className={styles.page} aria-busy={busy||loading}>
  <header className={styles.header}><p className={styles.eyebrow}>ADMINISTRACIÓN · GARCILOGA TALENT</p><h1>Operación On Demand</h1>
   <p className={styles.muted}>Bandeja privada del propietario. Cotiza servicios, gestiona procesos y comparte exclusivamente perfiles con consentimiento registrado. Contratación verificada no equivale a factura emitida.</p></header>
  {invitationUrl&&<section className={styles.card}><h2>Enlace privado de autorización</h2>
   <p>Compártelo directamente con la persona candidata. No lo publiques ni lo incluyas en una vacante pública. No se mostrará después de salir de esta pantalla.</p>
   <code style={{overflowWrap:'anywhere'}}>{invitationUrl}</code></section>}
  {error&&<p role="alert" className={styles.alert}>{error}</p>}{done&&<p role="status" className={styles.ok}>{done}</p>}
  {loading?<p>Cargando solicitudes…</p>:<>
   <section className={styles.grid}>
    <div className={styles.card}><h2>{data.requests.length}</h2><p>Solicitudes registradas</p></div>
    <div className={styles.card}><h2>{data.requests.filter(r=>!['closed','canceled'].includes(r.status)).length}</h2><p>Expedientes activos</p></div>
    <div className={styles.card}><h2>{data.requests.filter(r=>r.status==='payment_pending').length}</h2><p>Talent por uso · pendientes de pago</p></div>
    <div className={styles.card}><h2>{data.payments.filter(p=>p.status==='paid').length}</h2><p>Pagos de prueba conciliados por webhook</p></div>
   </section>
   {!data.requests.length&&<p>Todavía no hay solicitudes On Demand.</p>}
   {data.requests.map(item=>{
    const company=data.accounts.find(a=>a.id===item.account_id);
    const currentQuote=data.quotes.find(q=>q.request_id===item.id);
    const candidates=data.profiles.filter(p=>p.request_id===item.id&&!p.withdrawn_at);
    const placement=data.placements.find(p=>p.request_id===item.id);
    const activeSharedProfiles=data.profiles.filter(p=>p.request_id===item.id&&!p.withdrawn_at).length;
    const deadlineOverdue=item.service==='headhunting_success'&&!!item.target_at&&
     Date.parse(item.target_at)<Date.now()&&activeSharedProfiles<3;
    const scheduled=data.interviews.filter(e=>e.request_id===item.id&&e.status==='scheduled');
    const payment=data.payments.find(p=>p.request_id===item.id);
    const evaluation=data.evaluationSummary.find(e=>e.requestId===item.id);
    const privateInvites=network.invitations.filter(i=>i.request_id===item.id);
    const acceptedInvites=privateInvites.filter(i=>i.status==='accepted'&&i.consent_expires_at&&
      Date.parse(i.consent_expires_at)>Date.now());
    return <article className={styles.card} key={item.id}>
     <div className={styles.meta}><h2>{item.position_title}</h2><span className={styles.tag}>{item.status}</span></div>
     <p><strong>{company?.company_name??'Empresa'}</strong> · {item.service==='headhunting_success'?'HeadHunting por éxito':'Talent por uso'} · {item.openings} plaza(s)</p>
     <p className={styles.muted}>Contacto: {company?.contact_name} · {company?.contact_email} · {company?.contact_phone} · Confidencialidad: {item.confidentiality}</p>
     {item.target_at&&<p>Fecha objetivo contractual: <strong>{new Date(item.target_at).toLocaleDateString('es-MX')}</strong></p>}
     {item.service==='headhunting_success'&&<p>
      <strong>Presentación de talento autorizado:</strong> {activeSharedProfiles} perfil(es) vigente(s) ·
      meta mínima 3 y máxima 5 desde el inicio operativo.
      {deadlineOverdue&&<strong role="alert"> Compromiso vencido sin mínimo de perfiles activos; revisar solución con cliente y condiciones de garantía.</strong>}
     </p>}
     <details className={styles.details}><summary>Ver briefing completo</summary>
      {Object.entries(item.brief).filter(([,v])=>Boolean(v)).map(([k,v])=><p key={k}><strong>{k}:</strong> {v}</p>)}
     </details>
     {stages[item.status]&&<div className={styles.actions}>{stages[item.status].map(t=><button className={styles.secondary} disabled={busy} key={t.value} onClick={()=>{void post({action:'stage',requestId:item.id,status:t.value},'Estado actualizado.');}}>{t.label}</button>)}</div>}
     {['submitted','reviewing','quoted'].includes(item.status)&&<details className={styles.details} open={item.status==='reviewing'}>
      <summary>{currentQuote?'Revisar cotización emitida':'Emitir propuesta comercial'}</summary>
      <form className={styles.fields} onSubmit={e=>quote(e,item)}>
       {item.service==='headhunting_success'?<TextField label="Honorarios (% de sueldo bruto anual)" name="percentage" defaultValue={String(currentQuote?.percentage??18)} isRequired inputMode="decimal" />:
       <TextField label="Precio total por uso (MXN, sin IVA)" name="amount" defaultValue={String(currentQuote?.amount_cents?currentQuote.amount_cents/100:2500)} isRequired inputMode="decimal" />}
       <TextField label="Plazo de entrega (días naturales)" name="deliveryDays" defaultValue={String(30)} isRequired inputMode="numeric" />
       <TextField label="Perfiles mínimos" name="minProfiles" defaultValue={String(item.service==='headhunting_success'?3:0)} isRequired inputMode="numeric" />
       <TextField label="Perfiles máximos" name="maxProfiles" defaultValue={String(item.service==='headhunting_success'?5:0)} isRequired inputMode="numeric" />
       <TextField label="Garantía de reposición (días)" name="guaranteeDays" defaultValue={String(item.service==='headhunting_success'?60:0)} isRequired inputMode="numeric" />
       <TextArea label="Condiciones especiales" className={styles.full} name="specialTerms" maxLength={3500} placeholder="Requisitos de entrega, exclusividad, cancelaciones, supuestos de honorarios, confidencialidad y condiciones comerciales" />
       <div><button className={styles.primary} disabled={busy}>Enviar condiciones al cliente</button></div>
      </form></details>}
     {['accepted','sourcing'].includes(item.status)&&candidates.length===0&&<details className={styles.details} open={item.scorecard.length===0}>
      <summary>Configurar matriz de evaluación ponderada</summary>
      <p className={styles.muted}>Define de 2 a 10 competencias objetivas, con pesos enteros que sumen exactamente 100. No utilices atributos personales protegidos. La misma matriz se aplica a todos los candidatos.</p>
      <form onSubmit={e=>saveScorecard(e,item)}>
       <TextArea label="Una competencia por línea, separada del peso con |." className={styles.fullLabel} name="rubric" defaultValue={item.scorecard.length?item.scorecard.map(c=>c.name+' | '+c.weight).join('\n'):'Experiencia relevante | 40\nCompetencias técnicas | 35\nResolución de casos | 25'} isRequired rows={5} /><div className={styles.actions}><button className={styles.secondary} disabled={busy}>Guardar matriz</button></div>
      </form>
     </details>}
     {['accepted','sourcing','shortlist','interviews'].includes(item.status)&&<details className={styles.details}>
      <summary>Invitar talento de la red privada y verificar consentimiento</summary>
      <p className={styles.muted}>Solo se listan personas con consentimiento vigente para contacto y pertenencia a Talent Network. Se requiere autorización individual para revelar su perfil a esta empresa.</p>
      {network.candidates.length>0?<form className={styles.fields} onSubmit={e=>void invite(e,item)}>
       <label className={styles.fullLabel}>Persona candidata
        <select name="candidateId" required>
         {network.candidates.map(person=><option key={person.id} value={person.id}>{person.name} · {person.skills.slice(0,3).join(', ')}</option>)}
        </select>
       </label><button className={styles.secondary} disabled={busy}>Generar invitación privada</button>
      </form>:<p>No hay candidatos elegibles en Talent Network. Agrega o valida candidatos desde el panel privado de sourcing.</p>}
      {privateInvites.length>0&&<p>{privateInvites.length} invitación(es) · {acceptedInvites.length} autorización(es) vigente(s) para este expediente.</p>}
     </details>}
     {['sourcing','shortlist','interviews'].includes(item.status)&&<>
      <details className={styles.details}><summary>Presentar perfil con consentimiento</summary>
       <form className={styles.fields} onSubmit={e=>present(e,item)}>
        <TextField label="Identificador del perfil" name="displayCode" maxLength={80} minLength={2} placeholder="Perfil CS-01" isRequired />
        <p className={styles.full}>Las puntuaciones se calculan automáticamente con la matriz aprobada, una calificación objetiva y evidencia por competencia.</p>
        {item.scorecard.map((c,i)=><div className={styles.full} key={c.name}>
         <strong>{c.name} · Peso {c.weight}%</strong>
         <div className={styles.fields}>
          <TextField label="Calificación verificable (0–100)" name={'grade-'+i} isRequired inputMode="numeric" />
          <TextArea label="Evidencia de evaluación" name={'evidence-'+i} maxLength={1500} minLength={20} placeholder="Entrevista, ejercicio o resultados observados; evita datos protegidos" isRequired />
         </div>
        </div>)}
        <TextArea label="Resumen profesional aprobado para compartir" className={styles.full} name="summary" maxLength={2500} minLength={30} isRequired />
        <label>Autorización individual verificada
         <select name="invitationId" required disabled={!acceptedInvites.length}>
          {acceptedInvites.map(i=><option value={i.id} key={i.id}>{
           network.candidates.find(p=>p.id===i.candidate_id)?.name??'Candidato autorizado'
          } · Consentimiento confirmado</option>)}
         </select>
        </label>
        {!acceptedInvites.length&&<p className={styles.muted}>Ningún candidato ha aceptado aún la invitación de esta empresa. No se puede publicar un perfil sin autorización.</p>}
        <div><button className={styles.primary} disabled={busy||item.scorecard.length===0||!acceptedInvites.length}>Compartir perfil evaluado</button></div>
       </form></details>
      {candidates.length>0&&<details className={styles.details}>
       <summary>Coordinar entrevista con Google Meet, Microsoft Teams o Zoom</summary>
       <form className={styles.fields} onSubmit={e=>scheduleInterview(e,item)}>
        <label>Perfil evaluado<select name="profileId" required>{candidates.map(c=><option key={c.id} value={c.id}>{c.display_code}</option>)}</select></label>
        <Select label="Plataforma" name="provider" mark="required" options={[{ id: "google_meet", label: "Google Meet" }, { id: "microsoft_teams", label: "Microsoft Teams" }, { id: "zoom", label: "Zoom" }]} />
        <DatePicker label="Inicio (hora local del navegador)" name="startAt" mark="required" withTime />
        <DatePicker label="Fin (hora local del navegador)" name="endAt" mark="required" withTime />
        <TextField label="Enlace seguro de la reunión" className={styles.fullLabel} name="meetingUrl" maxLength={800} placeholder="https://meet.google.com/..." isRequired />
        <TextArea label="Nota interna / instrucciones para la entrevista" className={styles.fullLabel} name="note" maxLength={800} />
        <div className={styles.actions}><button className={styles.secondary} disabled={busy}>Programar entrevista</button></div>
       </form>
       <p className={styles.muted}>Solo se permiten dominios oficiales de Meet, Teams y Zoom. No se enviarán correos automáticos desde este formulario.</p>
      </details>}
      {scheduled.length>0&&<div className={styles.profile}>
       <h3>Entrevistas programadas</h3>
       {scheduled.map(e=><p key={e.id}>
        {candidates.find(c=>c.id===e.profile_id)?.display_code??'Perfil'} · {new Date(e.start_at).toLocaleString('es-MX')} · {e.provider} ·
        <a href={e.meeting_url} rel="noopener noreferrer" target="_blank">Abrir enlace</a>
       </p>)}
      </div>}
      {item.service==='headhunting_success'&&candidates.length>0&&<details className={styles.details}><summary>Registrar incorporación y preparar facturación</summary>
       <form className={styles.fields} onSubmit={e=>hire(e,item)}>
        <label>Perfil contratado<select name="profileId" required>{candidates.map(p=><option key={p.id} value={p.id}>{p.display_code}</option>)}</select></label>
        <DatePicker label="Fecha efectiva de incorporación" name="startDate" mark="required" />
        <TextField label="Salario mensual bruto acordado en MXN" name="monthlyGross" placeholder="40000.00" isRequired inputMode="decimal" />
        <TextArea label="Referencia de evidencia de contratación (oferta aceptada, confirmación del cliente y fecha efectiva)" className={styles.fullLabel} name="hireEvidence" maxLength={1500} minLength={20} isRequired rows={3} />
       <p className={styles.check}><input type="checkbox" name="hireVerified" required/> He verificado con evidencia la contratación y fecha de ingreso.</p>
        <div><button className={styles.primary} disabled={busy}>Registrar contratación verificada</button></div>
       </form></details>}
     </>}
     {payment&&<div className={styles.profile}>
      <h3>Estado financiero de este expediente · {payment.stripe_mode==='live'?'Stripe Live':'Stripe Test'}</h3>
      <p><strong>{payment.status}</strong> · Honorarios netos: {
       new Intl.NumberFormat('es-MX',{style:'currency',currency:payment.currency||'MXN'}).format(payment.net_cents/100)
      } · {payment.purpose==='headhunting_success'?'Contratación verificada':'Evaluación por uso'}</p>
      {payment.status==='paid'&&payment.tax_cents!==null&&payment.total_cents!==null&&
       <p>Impuestos calculados por Stripe: {
        new Intl.NumberFormat('es-MX',{style:'currency',currency:payment.currency||'MXN'}).format(payment.tax_cents/100)
       } · Total: {
        new Intl.NumberFormat('es-MX',{style:'currency',currency:payment.currency||'MXN'}).format(payment.total_cents/100)
       }</p>}
      <p className={styles.muted}>{payment.stripe_mode==='live'?'Cobro real registrado; el comprobante fiscal CFDI y la conciliación se gestionan por separado.':'Transacción de prueba; no constituye factura fiscal ni cobro de producción.'}</p>
     </div>}
     {item.service==='talent_per_use'&&evaluation&&<div className={styles.profile}>
      <h3>Seguimiento de evaluaciones privadas</h3>
      <p>{evaluation.invited} invitaciones · {evaluation.authorized} autorizaciones vigentes ·
       {evaluation.responses} respuestas · {evaluation.reviewed} revisiones humanas completas.</p>
      <p className={styles.muted}>La empresa realiza sus evaluaciones en su portal, sin directorio público de candidatos. Las respuestas revocadas no se muestran.</p>
     </div>}
     {placement&&<div className={styles.profile}>
       <p className={styles.ok}>Contratación verificada · Facturación: {placement.invoice_status}. Pendiente de emisión y conciliación en Stripe/Harkat.</p>
       {placement.fee_net_cents!=null&&<p><strong>Honorarios por contratación:</strong> {
        new Intl.NumberFormat('es-MX',{style:'currency',currency:placement.fee_currency??'MXN'}).format(placement.fee_net_cents/100)
       } antes de impuestos · {placement.fee_percentage}% del salario bruto anual acordado.</p>}
      </div>}
    </article>;
   })}
  </>}
 </main>;
}