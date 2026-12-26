'use client';
import LocalizedClient from "../localization/client";
import {useEffect,useState} from 'react';
import Link from 'next/link';
import type {EnterpriseCoursePanel} from '../../../lib/enterprise-course-operations';
import styles from './enterprise-course-operations.module.css';
import { Button, DatePicker, Select } from "../../ui";
type Notice={kind:'assigned';count:number}|{kind:'error'}|null;
const status:Record<EnterpriseCoursePanel['assignments'][number]['status'],string>={
 done:'Leído',in_progress:'En curso',not_started:'Sin iniciar',overdue:'Vencido',
};
export default function EnterpriseCourseOperations({org,data,enabled,notice,prefillId}:{
 org:string;data:EnterpriseCoursePanel|null;enabled:boolean;notice:Notice;prefillId:string;
}){
 const [person,setPerson]=useState('');
 const [team,setTeam]=useState('');
 useEffect(()=>{setPerson(data?.people.some(p=>p.id===prefillId)?prefillId:'');},[prefillId,data]);
 const root='/teams/'+encodeURIComponent(org);
 const canSubmit=Boolean(data&&data.courses.length&&(data.people.length||data.teams.length));
 return <LocalizedClient><section className={styles.root} aria-label="Asignación real de cursos">
  <div className={styles.section}>
   <div className={styles.heading}><div><h3>Asignar un curso publicado</h3>
    <p>La asignación se guarda en Garciloga, con validación de empresa, responsables y destinatarios. Su avance refleja lectura, no desempeño laboral.</p></div>
    <Link href={root+'/courses'} prefetch={false}>Gestión completa de cursos</Link></div>
   {notice?.kind==='assigned'&&<p className={styles.notice} role="status">Se procesó la solicitud para {notice.count} persona(s). Revisa abajo el estado registrado.</p>}
   {notice?.kind==='error'&&<p className={styles.notice+' '+styles.warning} role="alert">No se pudo realizar la asignación. Revisa el curso, las personas y la fecha; puedes abrir la gestión completa para más detalles.</p>}
   {!enabled?<p className={styles.note}>La asignación de cursos publicados no está habilitada en este entorno.</p>:
    !data?<p className={styles.note} role="status">No es posible consultar las asignaciones autorizadas en este momento. No se muestran datos estimados.</p>:
    !canSubmit?<p className={styles.note}>Necesitas al menos un curso publicado y una persona o equipo gestionable para asignar.</p>:
    <form method="post" action="/api/teams/course-assignments" className={styles.form}>
      <input type="hidden" name="action" value="assign"/>
      <input type="hidden" name="organization_id" value={org}/>
      <input type="hidden" name="return_to" value="suite360"/>
      <div className={styles.fields}>
       <Select label="Curso publicado" name="course_id" mark="required" defaultValue="" options={[{ id: String(""), label: "Selecciona un curso", disabled: true }, ...data.courses.map((c) => ({ id: String(c.id), label: c.title }))]} />
       <Select label="Persona destinataria" name="target" value={person} onChange={e=>setPerson(e)} options={[{ id: "", label: "Ninguna (usar equipo)" }, ...data.people.map((p) => ({ id: String(p.id), label: String(p.name) }))]} />
       <Select label="Equipo destinatario" name="team_id" value={String(team)} onChange={e=>setTeam(e)} options={[{ id: String(""), label: "Sin equipo" }, ...data.teams.map((t) => ({ id: String(t.id), label: t.name }))]} />
       <Select label="Competencia prioritaria" name="competency" defaultValue="" mark="required" options={[{ id: "", label: "Elige una competencia" }, ...dataCompetencies.map((c) => ({ id: String(c.key), label: String(c.label) }))]} />
       <Select label="Intensidad" name="emphasis" defaultValue="focused" options={[{ id: "base", label: "Base · practicar" }, { id: "focused", label: "Enfoque · reforzar" }, { id: "intensive", label: "Intensivo · práctica y revisión" }]} />
       <DatePicker label="Fecha objetivo" name="due_date" mark="required" />
      </div>
      <p className={styles.note}>Elige una persona, un equipo o ambos. Solo se procesarán los destinatarios que la base de datos confirme como gestionables. Los duplicados se consolidan según la regla del módulo.</p>
      <Button variant="secondary" type="submit" disabled={!person&&!team}>Asignar y guardar</Button>
    </form>}
  </div>
  {enabled&&data&&<div className={styles.section}>
    <div className={styles.heading}><div><h3>Asignaciones activas de tu alcance</h3><p>Registros persistidos con avance de lectura de lecciones publicadas.</p></div></div>
    {!data.assignments.length?<p className={styles.note}>No hay asignaciones visibles para tu equipo.</p>:
    <div className={styles.tableScroll} role="region" tabIndex={0} aria-label="Asignaciones recientes autorizadas">
      <table className={styles.table}><thead><tr><th>Persona</th><th>Curso</th><th>Lectura</th><th>Vence</th><th>Estado</th></tr></thead>
       <tbody>{data.assignments.map(a=><tr key={a.id}><th scope="row">{a.memberName}</th><td>{a.courseTitle}</td>
        <td>{a.read} / {a.total}</td><td>{a.dueAt.slice(0,10)}</td><td>{status[a.status]}</td></tr>)}</tbody></table>
    </div>}
    {data.assignments.length===12&&<p className={styles.note}>Se muestran hasta 12 asignaciones. Abre la gestión completa para ver todas.</p>}
   </div>}
 </section></LocalizedClient>;
}
const dataCompetencies=[
 {key:'communication',label:'Comunicación'},
 {key:'diagnosis',label:'Diagnóstico'},
 {key:'data',label:'Datos'},
 {key:'prioritization',label:'Priorización'},
 {key:'documentation',label:'Documentación'},
 {key:'deescalation',label:'Desescalamiento'},
 {key:'negotiation',label:'Negociación'},
 {key:'planning',label:'Planeación'},
 {key:'technical',label:'Técnica'},
 {key:'collaboration',label:'Colaboración'},
] as const;
