import Link from 'next/link';
import type {TeamPerson} from './manager-home';
import styles from '../components/orbit-surface.module.css';
/** Retains existing authorized management views without making them the home cover. */
export default function OrbitTeamHome({name,greeting,organizationName,base,people,unavailable,children}:{name:string;greeting:string;organizationName:string;base:string;people:TeamPerson[];unavailable?:boolean;children:React.ReactNode}){
 const completed=people.reduce((sum,p)=>sum+p.completed,0),total=people.reduce((sum,p)=>sum+p.total,0);
 return <div className={styles.surface}><header className={styles.hero}><p className={styles.eyebrow}>{organizationName} · ALCANCE AUTORIZADO</p><h1>{greeting}, <span translate="no">{name}</span>.</h1><p className={styles.muted}>Tu desarrollo y la gestión de tus equipos tienen espacios propios.</p><div className={styles.actions}><Link prefetch={false} className={styles.button} href="/inicio?vista=alumno">Mi progreso personal →</Link><Link prefetch={false} className={styles.button} href={base+'/progress'}>El equipo que dirijo →</Link></div></header>
 <section className={styles.metrics} aria-label="Resumen de gestión">{[['Personas visibles',unavailable?'—':people.length],['Actividades asignadas',unavailable?'—':total],['Actividades completadas',unavailable?'—':completed],['Pendientes observables',unavailable?'—':people.reduce((s,p)=>s+p.pending,0)]].map(([label,value])=><article key={label} className={styles.metric}><span>{label}</span><strong>{value}</strong><small>Dentro de tu estructura autorizada</small></article>)}</section>
 {unavailable&&<p className={styles.notice} role="status">Información no disponible. No se sustituyen lecturas fallidas por ceros.</p>}
 <section className={styles.panel}><h2>Gestiona desde cada módulo</h2><nav className={styles.actions}>{[['Personas',base+'/people'],['Equipos y jerarquía',base+'/organization'],['Asignaciones',base+'/assign'],['Competencias',base+'/skills'],['Analítica','/analytics']].map(([label,href])=><Link prefetch={false} className={styles.button} key={href} href={href}>{label} →</Link>)}</nav></section>
 <details className={styles.panel}><summary>Abrir gestión detallada y configuración de visibilidad</summary>{children}</details>
 </div>;
}
