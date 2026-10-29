import Link from 'next/link';
import type {TeamPerson} from './manager-home';
import styles from '../components/orbit-surface.module.css';
/** Retains existing authorized management views without making them the home cover. */
export default function OrbitTeamHome({name,greeting,organizationName,base,people,unavailable,children}:{name:string;greeting:string;organizationName:string;base:string;people:TeamPerson[];unavailable?:boolean;children:React.ReactNode}){
 const completed=people.reduce((sum,p)=>sum+p.completed,0),total=people.reduce((sum,p)=>sum+p.total,0);
 const measurable=people.filter(p=>typeof p.percent==='number'&&Number.isFinite(p.percent)&&p.percent>=0&&p.percent<=100);
 const average=measurable.length?Math.round(measurable.reduce((sum,p)=>sum+(p.percent??0),0)/measurable.length):null;
 const attention=people.reduce((sum,p)=>sum+p.pending,0);
 return <div className={styles.surface}><header className={`${styles.hero} ${styles.heroDesktop}`}><div className={styles.heroCopy}><p className={styles.eyebrow}>{organizationName} · ALCANCE AUTORIZADO</p><h1>{greeting}, <span translate="no">{name}</span>.</h1><p className={styles.muted}>Tu desarrollo y la gestión de tus equipos tienen espacios propios.</p><div className={styles.actions}><Link prefetch={false} className={styles.button} href="/inicio?vista=alumno">Mi progreso personal →</Link><Link prefetch={false} className={styles.button} href={base+'/progress'}>El equipo que dirijo →</Link></div></div><aside className={styles.heroSpotlight} aria-label="Progreso global autorizado"><span className={styles.heroSpotlightLabel}>AVANCE DE MI EQUIPO</span><strong>{unavailable||average===null?'—':average+'%'}</strong><p>{unavailable?'Datos de equipo no disponibles':measurable.length+' de '+people.length+' personas con avance disponible'}</p><Link prefetch={false} href={base+'/progress'}>Analizar equipo →</Link></aside></header>
 <section className={styles.metrics} aria-label="Resumen de gestión">{[['Personas visibles',unavailable?'—':people.length],['Actividades asignadas',unavailable?'—':total],['Actividades completadas',unavailable?'—':completed],['Pendientes observables',unavailable?'—':people.reduce((s,p)=>s+p.pending,0)]].map(([label,value])=><article key={label} className={styles.metric}><span>{label}</span><strong>{value}</strong><small>Dentro de tu estructura autorizada</small></article>)}</section>
 {!unavailable&&<section className="ox21-team-overview" aria-label="Vista de progreso del equipo bajo tu alcance">
  <h2>Mi equipo · resumen ejecutivo</h2>
  <div className="ox21-team-metrics">
   <article className="ox21-team-metric"><small>Avance medio con datos</small><strong>{average===null?'—':average+'%'}</strong>{average!==null&&<progress max={100} value={average} aria-label="Promedio del avance personal autorizado"/>}<small>{measurable.length} de {people.length} personas con avance disponible</small></article>
   <article className="ox21-team-metric"><small>Actividades completadas</small><strong>{completed}</strong><small>De {total} asignadas en el alcance autorizado</small></article>
   <article className="ox21-team-metric"><small>Pendientes observables</small><strong>{attention}</strong><small>No representa una evaluación de desempeño</small></article>
  </div>
  <nav className="ox21-team-links" aria-label="Vistas de progreso permitidas">
   <Link prefetch={false} href="/inicio?vista=alumno">Mi avance personal</Link>
   <Link prefetch={false} href={base+'/progress'}>Avance por equipo</Link>
   <Link prefetch={false} href={base+'/people'}>Personas autorizadas</Link>
  </nav>
 </section>}
 {unavailable&&<p className={styles.notice} role="status">Información no disponible. No se sustituyen lecturas fallidas por ceros.</p>}
 <section className={styles.panel}><h2>Gestiona desde cada módulo</h2><nav className={styles.actions}>{[['Personas',base+'/people'],['Equipos y jerarquía',base+'/organization'],['Asignaciones',base+'/assign'],['Competencias',base+'/skills'],['Analítica','/analytics']].map(([label,href])=><Link prefetch={false} className={styles.button} key={href} href={href}>{label} →</Link>)}</nav></section>
 <details className={styles.panel}><summary>Abrir gestión detallada y configuración de visibilidad</summary>{children}</details>
 </div>;
}
