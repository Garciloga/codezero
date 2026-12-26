import {DashboardValue} from '../components/platform-value';
import Link from 'next/link';
import type {TeamPerson} from './manager-home';
import styles from '../components/orbit-surface.module.css';
import hub from './orbit-action-hub.module.css';
import {orbitPeerEndorsementsEnabled} from '../../lib/orbit-peer-feature';
import SmartWelcomeBrief from '../components/smart-welcome-brief';
import type {WelcomeLocale} from '../../lib/smart-welcome';
/** Retains existing authorized management views without making them the home cover. */
export default function OrbitTeamHome({name,greeting,organizationName,base,people,unavailable,locale='es',view='manager',children}:{name:string;greeting:string;organizationName:string;base:string;people:TeamPerson[];unavailable?:boolean;locale?:WelcomeLocale;view?:'manager'|'company';children:React.ReactNode}){
 const completed=people.reduce((sum,p)=>sum+p.completed,0),total=people.reduce((sum,p)=>sum+p.total,0);
 const measurable=people.filter(p=>typeof p.percent==='number'&&Number.isFinite(p.percent)&&p.percent>=0&&p.percent<=100);
 const average=measurable.length?Math.round(measurable.reduce((sum,p)=>sum+(p.percent??0),0)/measurable.length):null;
 const attention=people.reduce((sum,p)=>sum+p.pending,0);
 return <div className={styles.surface+' '+hub.home} data-orbit-version="3" data-vision-master={view==="company"?"enterprise":"team"}><SmartWelcomeBrief locale={locale} signals={{view:'team',teamBase:base,teamMembers:unavailable?null:people.length,teamPending:unavailable?null:attention,teamUnavailable:Boolean(unavailable)}}/><header className={`${styles.hero} ${styles.heroDesktop}`}><div className={styles.heroCopy}><p className={styles.eyebrow}>{organizationName} · ALCANCE AUTORIZADO</p><h1>{greeting}, <span translate="no">{name}</span>.</h1><p className={styles.muted}>Tu desarrollo y la gestión de tus equipos tienen espacios propios.</p><div className={styles.actions}><Link prefetch={false} className={styles.button} href="/inicio?vista=alumno">Mi progreso personal →</Link><Link prefetch={false} className={styles.button} href={base+'/progress'}>El equipo que dirijo →</Link></div></div><aside className={styles.heroSpotlight} aria-label="Progreso global autorizado"><span className={styles.heroSpotlightLabel}>AVANCE DE MI EQUIPO</span><strong>{unavailable||average===null?'—':average+'%'}</strong><p>{unavailable?'Datos de equipo no disponibles':measurable.length+' de '+people.length+' personas con avance disponible'}</p><Link prefetch={false} href={base+'/progress'}>Analizar equipo →</Link></aside></header>

 <section className={hub.actionHub} aria-label="Acciones principales de gestión">
  <Link prefetch={false} className={hub.actionCard+' '+hub.actionPrimary} href={base+'/progress'}>
   <span className={hub.actionEyebrow}>AVANCE DE TU EQUIPO</span>
   <strong>{unavailable||average===null?'Progreso no disponible':average+'% de avance medio'}</strong>
   <span className={hub.actionDescription}>{unavailable?'Reintenta consultar las métricas autorizadas':measurable.length+' de '+people.length+' personas con datos válidos'}</span>
   <span className={hub.actionButton}>Ver progreso por equipo →</span>
  </Link>
  <Link prefetch={false} className={hub.actionCard} href={base+'/assign'}>
   <span className={hub.actionEyebrow}>TAREAS Y SEGUIMIENTO</span>
   <strong>{unavailable?'Pendientes no disponibles':attention+' pendientes observables'}</strong>
   <span className={hub.actionDescription}>Consulta asignaciones únicamente de tu estructura autorizada.</span>
   <span className={hub.actionFooter}>Ver asignaciones →</span>
  </Link>
  <Link prefetch={false} className={hub.actionCard} href="/inicio?vista=alumno">
   <span className={hub.actionEyebrow}>TAMBIÉN ERES APRENDIZ</span>
   <strong>Mi desarrollo profesional</strong>
   <span className={hub.actionDescription}>Retoma tus cursos y competencias individuales, fuera de la vista del equipo.</span>
   <span className={hub.actionFooter}>Ir a mi progreso →</span>
  </Link>
 </section>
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
 <DashboardValue view={view} locale={locale} base={base}/>
 <section className={styles.panel}><h2>Gestiona desde cada módulo</h2><nav className={styles.actions}>{[['Personas',base+'/people'],['Equipos y jerarquía',base+'/organization'],['Asignaciones',base+'/assign'],['Competencias',base+'/skills'],...(orbitPeerEndorsementsEnabled()?[['Reconocimientos',base+'/endorsements']]:[]),['Analítica','/analytics']].map(([label,href])=><Link prefetch={false} className={styles.button} key={href} href={href}>{label} →</Link>)}</nav></section>
 <details className={styles.panel}><summary>Abrir gestión detallada y configuración de visibilidad</summary>{children}</details>
 </div>;
}

