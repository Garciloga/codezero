import Link from 'next/link';
import {randomUUID} from 'node:crypto';
import {notFound} from 'next/navigation';
import {freeTimeContextForCurrentUser,freeMinutesLabel,freeWorkedMinutes,type FreeWorkSession} from '../../../../../lib/free-time-server';
import LocalizedContent from '../../../../components/localization/server';
import '../../../../design-system/app-components.css';
import { Button, DatePicker, Select, TextArea } from "../../../../ui";

export const dynamic='force-dynamic';
export const metadata={title:'Clock In y Time Tracking · Garciloga Free',robots:{index:false,follow:false}};
const stamps=(date:string)=>new Date(date).toLocaleString('es-MX',{timeZone:'America/Mexico_City',dateStyle:'medium',timeStyle:'short'});
const day=(date:string)=>new Date(date+'T12:00:00Z').toLocaleDateString('es-MX',{timeZone:'UTC',dateStyle:'medium'});
const categories:Record<string,string>={vacation:'Vacaciones',personal:'Permiso personal',other:'Otro permiso'};
const statuses:Record<string,string>={pending:'Pendiente',approved:'Aprobada',rejected:'Rechazada'};
const feedback:Record<string,string>={
 CLOCK_SAVED:'Tu movimiento se registró correctamente.',
 LEAVE_CREATED:'Tu solicitud de ausencia quedó guardada y pendiente de aprobación.',
 LEAVE_DECIDED:'La solicitud se actualizó correctamente.',
 ALREADY_CLOCKED_IN:'Ya tienes una jornada abierta. Debes cerrarla antes de registrar otra entrada.',
 NOT_CLOCKED_IN:'No hay una jornada abierta para esta acción.',
 BREAK_ALREADY_STARTED:'Ya estás en descanso.',
 BREAK_NOT_STARTED:'No hay ningún descanso abierto.',
 NOTE_TOO_LONG:'Tu nota debe tener como máximo 300 caracteres.',
 FREE_ORG_INACTIVE:'La organización ya no está en el plan gratuito. Este historial es de consulta.',
 INVALID_TIME_OFF:'Revisa las fechas; el periodo máximo por solicitud es de 31 días y puede solicitarse hasta 1 año adelante.',
 TIME_OFF_OVERLAP:'Ya existe una solicitud vigente o aprobada para estas fechas.',
 REQUEST_UNAVAILABLE:'La solicitud ya fue resuelta o dejó de estar disponible.',
 FORBIDDEN:'No tienes permisos para realizar este cambio.',
 FAILED:'No fue posible guardar el cambio. Comprueba tu conexión y vuelve a intentarlo.'
};
function Hidden({org,action}:{org:string;action:string}){
 return <><input type="hidden" name="organization_id" value={org}/>
  <input type="hidden" name="action" value={action}/></>;
}
function ClockForm({org,action,label,note}:{org:string;action:string;label:string;note?:boolean}){
 return <form action="/api/organizations/free/time" method="post" className="gds-clock-form">
  <Hidden org={org} action={action}/>
  <input type="hidden" name="request_id" value={randomUUID()}/>
  {note&&<TextArea label="Nota de la jornada (opcional)" name="note" maxLength={300} placeholder="¿Qué trabajaste hoy?" rows={2} />}
  <Button type="submit">{label}</Button>
 </form>;
}
export default async function FreeTimePage({params,searchParams}:{
 params:Promise<{organizationId:string}>;searchParams:Promise<{result?:string}>}){
 const {organizationId}=await params;
 const data=await freeTimeContextForCurrentUser(organizationId);
 if(!data)notFound();
 const {result}=await searchParams;
 const {organization,ownSessions,teamSessions,ownLeave,teamLeave,members,isOwner,canWrite}=data;
 const active=ownSessions.find(s=>s.clock_out_at===null);
 const total=ownSessions.filter(s=>s.clock_out_at!==null).reduce((t,s)=>t+freeWorkedMinutes(s),0);
 const names=new Map(members.map(m=>[m.user_id,m.display_name]));
 const totals=new Map<string,number>();
 for(const session of teamSessions.filter(s=>s.clock_out_at!==null))
  totals.set(session.user_id,(totals.get(session.user_id)??0)+freeWorkedMinutes(session));
 const open=teamSessions.filter(s=>s.clock_out_at===null);
 const title=organization.name;
 const fmtSession=(s:FreeWorkSession)=><li key={s.id}>
  <span><strong>{stamps(s.clock_in_at)} — {s.clock_out_at?stamps(s.clock_out_at):'En curso'}</strong>
   {s.work_note&&<small translate="no">{s.work_note}</small>}</span>
  <span>{freeMinutesLabel(freeWorkedMinutes(s))}
   {s.break_seconds>0&&<small>Descansos: {freeMinutesLabel(Math.floor(s.break_seconds/60))}</small>}</span>
 </li>;
 const state=active?active.break_started_at?'En descanso':'Jornada abierta':'Sin jornada abierta';
 return <LocalizedContent><main className="wrap gx-page gds-app">
  <p><Link href={canWrite?'/organizations/free/'+organizationId:'/teams/'+organizationId}>
   Volver a la organización</Link></p>
  <header className="gx-heading"><p className="gx-eyebrow">{canWrite?'Garciloga Free · Operación básica':'Historial del periodo gratuito'}</p><h1>Clock In, Time Tracking y Time Off</h1>
   <p>Empresa: <span translate="no">{title}</span>. Registro sencillo de jornadas, descansos y solicitudes de ausencia. Horarios mostrados en Ciudad de México.</p>
  </header>
  {result&&<p className="gds-callout" role={['CLOCK_SAVED','LEAVE_CREATED','LEAVE_DECIDED'].includes(result)?'status':'alert'}>
   {feedback[result]??feedback.FAILED}</p>}
  {!canWrite&&<section className="card"><h2>Historial conservado</h2>
   <p>Tu organización ahora tiene contratación empresarial. Estos registros del plan gratuito son de solo lectura; las nuevas marcas se realizan en el módulo empresarial de asistencia, si está contratado y configurado.</p>
   <Link href="/asistencia">Ir a asistencia empresarial</Link>
  </section>}
  <section className="gds-kpis" aria-label="Resumen de mi tiempo">
   <div className="card gds-kpi"><span className="gds-kpi-label">Estado</span><strong className="gds-kpi-value">{state}</strong></div>
   <div className="card gds-kpi"><span className="gds-kpi-label">Tiempo neto de la jornada</span><strong className="gds-kpi-value">{active?freeMinutesLabel(freeWorkedMinutes(active)):'—'}</strong></div>
   <div className="card gds-kpi"><span className="gds-kpi-label">Jornadas cerradas · 30 días</span><strong className="gds-kpi-value">{freeMinutesLabel(total)}</strong></div>
   <div className="card gds-kpi"><span className="gds-kpi-label">Mis solicitudes de ausencia</span><strong className="gds-kpi-value">{ownLeave.length}</strong></div>
  </section>
  <div className="gds-split">
   <div className="gds-split-main">
    <section className="card"><h2>Mi jornada</h2>
     <p>{active?active.break_started_at?'Estado: en descanso':'Estado: jornada abierta':'Estado: sin jornada abierta'}</p>
     {active&&<p>Entrada: <strong>{stamps(active.clock_in_at)}</strong>
      {' · '}Tiempo neto: <strong>{freeMinutesLabel(freeWorkedMinutes(active))}</strong></p>}
     {canWrite&&<div className="gds-clock-actions">
      {!active?<ClockForm org={organizationId} action="clock_in" label="Registrar entrada"/>:
      <>{active.break_started_at?
        <ClockForm org={organizationId} action="break_end" label="Terminar descanso"/>:
        <ClockForm org={organizationId} action="break_start" label="Iniciar descanso"/>}
        <ClockForm org={organizationId} action="clock_out" label="Registrar salida" note/></>}
     </div>}
     <p className="muted">Las horas se registran con el reloj del servidor; no se solicita GPS, cámara ni biometría. Para ver el tiempo actualizado, recarga la página.</p>
    </section>
    <section className="card"><h2>Mi tiempo trabajado</h2>
     <p className="muted"><strong>{freeMinutesLabel(total)}</strong> en jornadas cerradas de los últimos 30 días. Las jornadas abiertas se muestran por separado.</p>
     {ownSessions.length?<ul className="gds-row-list">{ownSessions.map(fmtSession)}</ul>:<p className="gds-empty-inline">Aún no tienes jornadas registradas.</p>}
    </section>
    <section className="card"><h2>Time Off · Mis ausencias</h2>
     {ownLeave.length?<ul className="gds-row-list">{ownLeave.map(r=><li key={r.id}>
      <span><strong>{categories[r.category]}</strong><small>{day(r.starts_on)} a {day(r.ends_on)}</small></span>
      <span className="gds-status-pill">{statuses[r.status]}</span>
     </li>)}</ul>:<p className="gds-empty-inline">Sin solicitudes de ausencia.</p>}
     <p className="muted">Este control básico no calcula saldo vacacional ni sustituye una política laboral o nómina.</p>
    </section>
    {isOwner&&<>
     <section className="card"><h2>Resumen del equipo · últimos 30 días</h2>
      <p className="muted">El responsable puede consultar los tiempos registrados por cada persona, no su actividad fuera de la plataforma.</p>
      <p><Link className="btn secondary" href={'/api/organizations/free/time/export?organization_id='+organizationId}>
       Exportar CSV básico</Link></p>
      {members.length?<ul className="gds-row-list">{members.map(m=><li key={m.user_id}>
       <span><strong translate="no">{m.display_name}</strong>{open.some(o=>o.user_id===m.user_id)&&<small>Jornada en curso</small>}</span>
       <strong>{freeMinutesLabel(totals.get(m.user_id)??0)}</strong>
      </li>)}</ul>:<p className="gds-empty-inline">Sin colaboradores.</p>}
     </section>
     <section className="card"><h2>Aprobar solicitudes de Time Off</h2>
      {teamLeave.length?<ul className="gds-row-list">{teamLeave.map(r=><li key={r.id}>
       <span><strong translate="no">{names.get(r.user_id)??'Integrante histórico'}</strong>
        <small>{categories[r.category]} · {day(r.starts_on)} a {day(r.ends_on)}</small></span>
       {canWrite&&r.status==='pending'?<span className="gds-heading-actions">
        {(['approved','rejected'] as const).map(decision=><form key={decision} action="/api/organizations/free/time" method="post">
         <Hidden org={organizationId} action="decide_leave"/>
         <input type="hidden" name="leave_id" value={r.id}/>
         <input type="hidden" name="decision" value={decision}/>
         <button className={decision==='approved'?'btn':'btn secondary'} type="submit">{decision==='approved'?'Aprobar':'Rechazar'}</button>
        </form>)}
       </span>:<span className="gds-status-pill">{statuses[r.status]}</span>}
      </li>)}</ul>:<p className="gds-empty-inline">No hay solicitudes recientes.</p>}
     </section>
    </>}
   </div>
   <aside className="gds-split-side">
    {canWrite&&<form className="card" action="/api/organizations/free/time" method="post">
     <h2>Solicitar ausencia</h2>
     <Hidden org={organizationId} action="request_leave"/>
     <Select label="Tipo" name="category" mark="required" options={[{ id: "vacation", label: "Vacaciones" }, { id: "personal", label: "Permiso personal" }, { id: "other", label: "Otro permiso" }]} />
     <DatePicker label="Desde" name="starts_on" mark="required" />
     <DatePicker label="Hasta" name="ends_on" mark="required" />
     <p className="muted">Para cuidar tu privacidad, esta solicitud registra únicamente el tipo y las fechas. No envíes diagnósticos ni justificantes médicos aquí; solicita un canal privado a Recursos Humanos si fuera necesario.</p>
     <Button variant="secondary" type="submit">Solicitar ausencia</Button>
    </form>}
    <section className="card"><h2>Más funciones con un plan empresarial</h2>
     <p>Programación de turnos, políticas de asistencia, correcciones auditadas, calendarios avanzados, reportes completos y preparación de nómina requieren un módulo empresarial habilitado.</p>
     {canWrite&&isOwner&&<Link href={'/organizations/free/'+organizationId+'/upgrade'} className="btn">Mejorar mi organización</Link>}
    </section>
   </aside>
  </div>
 </main></LocalizedContent>;
}
