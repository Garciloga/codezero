'use client';
import {useState} from 'react';
import Link from 'next/link';
import type {DevelopmentPanel} from '../../../lib/enterprise-development-operations';
import {meetingProviderLabel} from '../../../lib/growth-suite/one-on-one-model';
import styles from './enterprise-development-operations.module.css';
import { Button, DatePicker, TextArea, TextField } from "../../ui";
type Notice={op:'meeting'|'mentor'|'plan';ok:boolean}|null;
export default function EnterpriseDevelopmentOperations({org,data,growth,notice}:{
 org:string;data:DevelopmentPanel|null;growth:boolean;notice:Notice;
}){
 const root='/teams/'+encodeURIComponent(org);
 const [other,setOther]=useState('');
 const [pair,setPair]=useState('');
 const [activity,setActivity]=useState('');
 const [target,setTarget]=useState('');
 const ready=Boolean(data);
 return <section className={styles.root} aria-label="Desarrollo real de personas">
 {notice&&<p className={styles.notice} role={notice.ok?'status':'alert'}>
  {notice.ok?'La operación se guardó. El registro actualizado está disponible en su módulo.':
   'No fue posible guardar el cambio. Verifica los datos y permisos en el módulo correspondiente.'}
 </p>}
 <div className={styles.grid}>
  <article className={styles.card}>
   <h3>Reuniones 1:1</h3>
   <p>Propón una reunión real con alguien que te reporte. Podrás incluir un enlace de Google Meet, Microsoft Teams, Zoom u otra sala HTTPS.</p>
   {!growth?<p className={styles.muted}>Reuniones 1:1 no habilitadas en este entorno.</p>:
    !ready||data!.meetings===null?<p role="status" className={styles.muted}>Reuniones no disponibles para consulta.</p>:
    <>
    {data!.meetingCandidates.length?<form method="post" action="/api/teams/one-on-ones">
     <input name="organization_id" type="hidden" value={org}/>
     <input name="action" type="hidden" value="propose"/>
     <input name="return_to" type="hidden" value="suite360"/>
     <label>Persona<select name="other_id" required value={other} onChange={e=>setOther(e.target.value)}>
       <option value="">Selecciona integrante</option>{data!.meetingCandidates.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}
     </select></label>
     <DatePicker label="Fecha y hora (UTC)" name="starts_at" mark="required" withTime />
     <TextArea label="Agenda" name="agenda" maxLength={2000} minLength={10} placeholder="Objetivos y puntos a conversar" isRequired />
     <TextField label="Enlace opcional de reunión" name="meeting_url" maxLength={3000} placeholder="https://meet.google.com/..." />
     <Button variant="secondary" type="submit" disabled={!other}>Proponer 1:1</Button>
    </form>:<p className={styles.muted}>No hay reportes directos para proponer una nueva reunión desde esta vista.</p>}
    {data!.meetings.length?<ul aria-label="Reuniones 1:1 registradas">
     {data!.meetings.slice(0,5).map(row=><li key={row.id}>
       <strong>{row.starts_at.slice(0,16).replace('T',' ')} UTC · {row.status}</strong>
       <small>{row.agenda}</small>
       {row.meeting_url&&<a href={row.meeting_url} target="_blank" rel="noopener noreferrer nofollow">
        Abrir {meetingProviderLabel(row.meeting_url)}</a>}
     </li>)}
    </ul>:<p className={styles.muted}>Sin reuniones registradas.</p>}</>}
   <Link href={root+'/one-on-ones'} prefetch={false}>Gestionar invitaciones, enlaces y acuerdos</Link>
  </article>
  <article className={styles.card}>
   <h3>Sesiones de mentoría</h3>
   <p>Propón una sesión dentro de una mentoría que ambas personas ya aceptaron. El mentor documenta resultados y la otra persona valida el cierre.</p>
   {!growth?<p className={styles.muted}>Mentorías no habilitadas.</p>:
    !ready||data!.mentorPairs===null||data!.sessions===null?
       <p className={styles.muted} role="status">No se pudo consultar tu historial privado de mentorías.</p>:
     <>
     {data!.mentorPairs.length?<form method="post" action="/api/teams/mentoring-sessions">
      <input name="organization_id" type="hidden" value={org}/>
      <input name="action" type="hidden" value="propose"/>
      <input name="return_to" type="hidden" value="suite360"/>
      <label>Mentoría activa<select name="pair_id" value={pair} required onChange={e=>setPair(e.target.value)}>
       <option value="">Selecciona una mentoría</option>{data!.mentorPairs.map(p=><option key={p.id} value={p.id}>{p.label}</option>)}
      </select></label>
      <DatePicker label="Fecha y hora (UTC)" name="scheduled_at" mark="required" withTime />
      <TextArea label="Objetivo" name="agenda" maxLength={1800} minLength={10} isRequired />
      <Button variant="secondary" type="submit" disabled={!pair}>Proponer sesión</Button>
     </form>:<p className={styles.muted}>No tienes acuerdos de mentoría aceptados.</p>}
     {data!.sessions.length?<ul aria-label="Sesiones de mentoría registradas">
      {data!.sessions.slice(0,5).map(row=><li key={row.id}><strong>{row.scheduled_at.slice(0,16).replace('T',' ')} UTC · {row.state}</strong><small>{row.agenda}</small></li>)}
     </ul>:<p className={styles.muted}>Sin sesiones de mentoría registradas.</p>}
     </>}
   <Link href={root+'/mentoring-sessions'} prefetch={false}>Abrir mentorías y validar resultados</Link>
  </article>
  <article className={styles.card}>
   <h3>Planes de desarrollo</h3>
   <p>Guarda un plan de formación con objetivo, actividad y persona responsable. La asignación comienza al activar el borrador.</p>
   {!ready||data!.planPeople===null||data!.activities===null?
    <p role="status" className={styles.muted}>Planes no disponibles para consulta.</p>:
    <>
    {data!.planPeople.length&&data!.activities.length?<form method="post" action="/api/teams/training-plans">
      <input name="organization_id" type="hidden" value={org}/>
      <input name="action" type="hidden" value="save"/>
      <input name="return_to" type="hidden" value="suite360"/>
      <input name="owner_id" type="hidden" value={data!.viewerId}/>
      <TextField label="Nombre" name="name" maxLength={120} minLength={3} isRequired />
      <TextArea label="Objetivo" name="objective" maxLength={1500} minLength={10} isRequired />
      <label>Actividad<select name="activity" required value={activity} onChange={e=>setActivity(e.target.value)}>
        <option value="">Elige una actividad</option>{data!.activities.map(a=><option key={a.id} value={a.id}>{a.title}</option>)}
      </select></label>
      <label>Persona destinataria<select name="target" required value={target} onChange={e=>setTarget(e.target.value)}>
       <option value="">Selecciona persona</option>{data!.planPeople.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}
      </select></label>
      <DatePicker label="Fecha límite" name="due_date" mark="required" />
      <Button variant="secondary" type="submit" disabled={!activity||!target}>Guardar borrador de plan</Button>
     </form>:<p className={styles.muted}>Se necesita una actividad activa y una persona gestionable para crear un plan.</p>}
     {data!.plans&&data!.plans.length>0&&<ul aria-label="Planes guardados por ti">
       {data!.plans.slice(0,5).map(p=><li key={p.id}>
         <Link href={root+'/plans/'+encodeURIComponent(p.id)} prefetch={false}>{p.name}</Link>
         <small>{p.state} · vence {p.due_date}</small>
       </li>)}
     </ul>}</>}
   <Link href={root+'/plans'} prefetch={false}>Administrar y activar planes</Link>
  </article>
 </div>
 <p className={styles.muted}>Los registros se guardan mediante las operaciones existentes y sus comprobaciones de sesión y permisos. Las salas externas no se crean automáticamente.</p>
 </section>;
}
