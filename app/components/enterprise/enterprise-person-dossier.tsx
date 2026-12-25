'use client';
import LocalizedClient from "../localization/client";
import {useState} from 'react';
import Link from 'next/link';
import type {PersonDossier} from '../../../lib/enterprise-person-dossier';
import {meetingProviderLabel} from '../../../lib/growth-suite/one-on-one-model';
import styles from './enterprise-person-dossier.module.css';
import { Button } from "../../ui";
const stateLabels:Record<string,string>={proposed:'Propuesta',accepted:'Confirmada',completed:'Terminada',cancelled:'Cancelada',draft:'Borrador',active:'Activo',closed:'Cerrado',commented:'Con comentarios'};
export default function EnterprisePersonDossier({data,org,memberId}:{
 data:PersonDossier|null;org:string;memberId:string;
}){
 const [selected,setSelected]=useState<string|null>(null);
 if(!data)return <LocalizedClient><section className={styles.root} role="status">El resumen integral no está disponible para esta persona y sus permisos.</section></LocalizedClient>;
 const base='/teams/'+encodeURIComponent(org),q=new URLSearchParams({integrante:memberId}).toString();
 const records=data.evidence.months;
 const month=selected&&records.some(x=>x.month===selected)?selected:records[records.length-1]?.month;
 const active=records.find(x=>x.month===month);
 const peak=Math.max(1,...records.map(x=>x.reviews));
 const reviews=data.evidence.status==='ready'?records.reduce((sum,m)=>sum+m.reviews,0):null;
 return <LocalizedClient><section className={styles.root} aria-label="Expediente empresarial integral 360">
  <header className={styles.head}><div>
   <span className={styles.eyebrow}>GARCILOGA · EXPEDIENTE 360</span>
   <h2>Desarrollo y seguimiento de esta persona</h2>
   <p>Datos académicos, reuniones y planes recuperados desde sus módulos reales. No son calificaciones automáticas de desempeño ni predicciones laborales.</p>
  </div><Link href={base+'/suite-360/atlas?'+q} prefetch={false}>Abrir Atlas de trazabilidad ↗</Link></header>
  <div className={styles.stats}>
   <article><span>Revisiones académicas registradas</span><strong>{reviews===null?'—':data.evidence.incomplete?'Parcial':reviews}</strong><small>Con revisión humana y evidencia válida, en el periodo consultado</small></article>
   <article><span>Planes de desarrollo registrados</span><strong>{data.plans.status==='ready'?(data.plans.incomplete?'15+':data.plans.rows.length):'—'}</strong><small>El estado y las metas se confirman en su módulo</small></article>
   <article><span>Reuniones 1:1 compartidas contigo</span><strong>{data.oneOnOnes.status==='ready'?data.oneOnOnes.rows.length:'—'}</strong><small>Solo aquellas en las que tú también participas; últimos 12 visibles</small></article>
   <article><span>Sesiones de mentoría compartidas contigo</span><strong>{data.mentoring.status==='ready'?data.mentoring.rows.length:'—'}</strong><small>Solo mentorías activas y aceptadas, últimos 12 registros</small></article>
  </div>
  <section className={styles.panel}>
   <div className={styles.panelHead}><h3>24 meses de práctica verificada</h3><p>Selecciona un mes para consultar el número de revisiones válidas. Los meses vacíos no se rellenan con estimaciones.</p></div>
   {data.evidence.status!=='ready'?<p role="status">No se pudo consultar el historial de evidencia autorizado.</p>:<>
    {data.evidence.incomplete&&<p className={styles.warning} role="status">Consulta parcial por límite de registros; los resultados no representan el total del periodo.</p>}
    <div className={styles.monthScroll} tabIndex={0} role="region" aria-label="Evidencia mensual durante 24 meses">
     <div className={styles.months}>
      {records.map(row=><Button variant="secondary" key={row.month} onClick={()=>setSelected(row.month)} aria-pressed={row.month===month} aria-label={row.month+': '+row.reviews+' revisiones académicas'}>
       <span className={styles.bar}><i style={{height:Math.max(0,Math.round(row.reviews/peak*100))+'%'}}/></span>
       <small>{row.month.slice(5)}/{row.month.slice(2,4)}</small></Button>)}
     </div>
    </div>
    {active&&<p className={styles.monthDetail}><strong>{active.month}:</strong> {active.reviews} revisiones · {active.skills} competencias con evidencia · {active.types.project} proyectos · {active.types.deliverable} entregables · {active.types.capstone} integradoras · {active.types.exercise} ejercicios.</p>}
   </>}
  </section>
  <div className={styles.columns}>
   <section className={styles.panel}><div className={styles.panelHead}><h3>Planes formativos</h3><Link href={base+'/growth-plan?target='+encodeURIComponent(memberId)} prefetch={false}>Gestionar plan</Link></div>
    {data.plans.status!=='ready'?<p>Planes no disponibles para esta consulta.</p>:
     data.plans.rows.length?<ul>{data.plans.rows.slice(0,6).map(p=><li key={p.id}>
       <strong>{stateLabels[p.state]??'Estado registrado: '+p.state}</strong>
       <small>Creado: {p.created_at.slice(0,10)}{p.due_at?' · Vence: '+p.due_at.slice(0,10):''}</small>
      </li>)}</ul>:<p className="gds-empty-inline">No hay planes visibles en esta fuente.</p>}
   </section>
   <section className={styles.panel}><div className={styles.panelHead}><h3>Reuniones 1:1</h3><Link href={base+'/one-on-ones'} prefetch={false}>Ver mis reuniones</Link></div>
    {data.oneOnOnes.status==='disabled'?<p>Módulo de reuniones no habilitado.</p>:
     data.oneOnOnes.status!=='ready'?<p>No fue posible consultar reuniones compartidas.</p>:
     data.oneOnOnes.rows.length?<ul>{data.oneOnOnes.rows.slice(0,6).map(m=><li key={m.id}>
       <strong>{stateLabels[m.status]??m.status}</strong><small>{m.starts_at.slice(0,16).replace('T',' ')} UTC</small>
       {m.meeting_url&&<a href={m.meeting_url} target="_blank" rel="noopener noreferrer nofollow">Entrar a {meetingProviderLabel(m.meeting_url)}</a>}
      </li>)}</ul>:<p className="gds-empty-inline">No hay reuniones 1:1 compartidas con tu usuario.</p>}
   </section>
   <section className={styles.panel}><div className={styles.panelHead}><h3>Mentorías</h3><Link href={base+'/mentoring-sessions'} prefetch={false}>Mis mentorías</Link></div>
    {data.mentoring.status==='disabled'?<p>Módulo de mentorías no habilitado.</p>:
     data.mentoring.status!=='ready'?<p>Sesiones de mentoría no disponibles.</p>:
     data.mentoring.rows.length?<ul>{data.mentoring.rows.slice(0,6).map(m=><li key={m.id}>
       <strong>{stateLabels[m.state]??m.state}</strong><small>{m.scheduled_at.slice(0,16).replace('T',' ')} UTC</small>
      </li>)}</ul>:<p className="gds-empty-inline">No hay sesiones compartidas de mentorías aceptadas.</p>}
   </section>
  </div>
  <footer className={styles.footer}>
   <p>Las decisiones PRISMA solo aparecen en el Atlas tras validar autorización y consentimiento para cada intento. Las reuniones y mentorías privadas nunca se muestran a un administrador por su cargo si no participa en ellas.</p>
   <Link href={base+'/suite-360?'+new URLSearchParams({vista:'personas'}).toString()} prefetch={false}>Volver a Suite 360</Link>
  </footer>
 </section></LocalizedClient>;
}
