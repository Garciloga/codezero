import Link from 'next/link';
import type {CSSProperties} from 'react';
import type {StudentHomeData} from './student-home';
import LineIcon from '../components/line-icon';
import FocusSession from '../components/focus-session';
import {detroidEnabled} from '../../lib/detroid/server';
import styles from '../components/orbit-surface.module.css';

/**
 * Orbit X · Action Hub.
 * Server-projected, account-scoped data only: no fictional achievements,
 * guessed streaks, generated teammates or client-side role assertions.
 */
export default function OrbitHome({data,details}:{data:StudentHomeData;details:React.ReactNode}){
 const position=data.position,progress=position?.percent;
 const percent=typeof progress==='number'&&Number.isFinite(progress)&&progress>=0&&progress<=100?progress:null;
 const href=position?.nextHref??data.pickPositionHref;
 const prisma=detroidEnabled();
 const competencies=data.evidenceUnavailable?[]:data.competencies
  .filter(c=>c.count>=3&&Number.isInteger(c.level)&&c.level>=0&&c.level<=4)
  .slice().sort((a,b)=>b.level-a.level||a.name.localeCompare(b.name)).slice(0,4);
 const links=[
  ['Mi ruta',data.pickPositionHref,'route','Continuar mi desarrollo'],
  ['Entregables','/positions','assignment','Consultar actividades'],
  ['Competencias','/competencies','competency','Evidencias revisadas'],
  ['Analytics','/analytics','analytics','Analizar mi progreso'],
  ...(prisma?[['Prisma','/detroid','prisma','Practicar decisiones']]:[]),
 ];
 const courseRows=data.courses?.status==='ready'?data.courses.courses.slice(0,3):[];
 const activityRows=[
  ...(data.academic?.recent??[]).slice(0,3).map(a=>({id:'learning-'+a.id,title:a.title,href:a.href,kind:'Entregable registrado',icon:'assignment'})),
  ...data.notices.slice(0,3).map(n=>({id:'notice-'+n.id,title:n.title,href:n.href,kind:'Notificación',icon:'bell'})),
 ].slice(0,5);
 return <div className={styles.surface} data-experience="orbit-x" data-action-hub="personal">
  <header className={`${styles.hero} ${styles.heroDesktop}`}>
   <div className={styles.heroCopy}>
    <p className={styles.eyebrow}>GARCILOGA · {data.dateLabel}</p>
    <h1>{data.greeting}, <span translate="no">{data.name}</span>.</h1>
    <p className={styles.muted}>Un paso a la vez, construye tu futuro profesional.</p>
    <div className={styles.actions}>
     <Link className={styles.button} prefetch={false} href={href}>{position?.nextTitle?'Continuar aprendizaje':'Explorar mi ruta'} →</Link>
     <Link prefetch={false} className={styles.button} href="/analytics">Ver mi avance</Link>
    </div>
   </div>
   <aside className={styles.heroSpotlight} aria-label="Tu siguiente paso">
    <span className={styles.heroSpotlightLabel}>TU AVANCE PROFESIONAL</span>
    <strong>{percent===null?'—':percent+'%'}</strong>
    <p>{percent===null?'Avance de ruta no disponible':position?.title??'Mi ruta de desarrollo'}</p>
    <Link prefetch={false} href={href}>Continuar ahora <LineIcon kind="navigate" size={16}/></Link>
   </aside>
  </header>

  <section className={styles.actionHub} aria-labelledby="ox3-hub-title">
   <div className={styles.sectionHeading}>
    <div><span className={styles.eyebrow}>TU ESPACIO DE HOY</span><h2 id="ox3-hub-title">Lo más importante, primero</h2></div>
    <Link prefetch={false} href="/notifications" className={styles.sectionLink}><LineIcon kind="bell" size={16}/> {data.unread===null?'Mis avisos':data.unread===0?'Mis avisos':`${data.unread} avisos`}</Link>
   </div>
   <div className={styles.actionGrid}>
    <article className={styles.actionPrimary}>
     <div className={styles.actionCardTop}><span className={styles.actionIcon}><LineIcon kind="route" size={24}/></span><span className={styles.actionTag}>CONTINÚA DONDE LO DEJASTE</span></div>
     <h3>{position?.nextTitle??(data.learningUnavailable?'Ruta temporalmente no disponible':position?.title??'Encuentra tu próxima ruta')}</h3>
     <p>{position?.title??'Selecciona una posición para comenzar a desarrollarte.'}</p>
     {percent!==null&&position?<div className={styles.actionProgress}><progress max={100} value={percent} aria-label="Avance real de mi ruta"/><strong>{percent}%</strong></div>:<p className={styles.actionStatus}>El avance se mostrará al tener datos verificables.</p>}
     <Link className={styles.actionCta} prefetch={false} href={href}> {position?.nextTitle?'Continuar actividad':'Abrir mi ruta'} <LineIcon kind="navigate" size={20}/></Link>
    </article>
    <article className={styles.actionSecondary}>
     <span className={styles.actionIcon}><LineIcon kind="task" size={24}/></span><div><span className={styles.actionTag}>RETO DEL DÍA</span>
     <h3>Practica una decisión</h3><p>Encuentra una actividad breve entre los casos disponibles. Completarla no implica certificación.</p></div>
     <Link prefetch={false} href="/weekly-cases" className={styles.actionOutline}>Elegir un reto <LineIcon kind="navigate" size={16}/></Link>
    </article>
    <article className={styles.actionSecondary}>
     <span className={styles.actionIcon}><LineIcon kind="bell" size={24}/></span><div><span className={styles.actionTag}>TU ACTIVIDAD</span>
     <h3>{data.unread===null?'Avisos no disponibles':data.unread===0?'Todo al día':data.unread===1?'1 aviso pendiente':`${data.unread} avisos pendientes`}</h3>
     <p>Consulta recordatorios y mensajes asociados a tu cuenta.</p></div>
     <Link prefetch={false} href="/notifications" className={styles.actionOutline}>Abrir notificaciones <LineIcon kind="navigate" size={16}/></Link>
    </article>
   </div>
  </section>

  <section className={styles.metrics} aria-label="Indicadores personales verificables">
   <Link prefetch={false} href={href} className={`${styles.metric} ${styles.metricLink} ${styles.metricFeature}`} aria-label="Consultar avance y continuar mi ruta">
    <div className={styles.metricTitle}><span>Mi avance de ruta</span><span className={styles.metricIcon}><LineIcon kind="progress"/></span></div>
    <div className={styles.metricFeaturedContent}>
     <div className={styles.metricRing} style={{'--orbit-percent':`${percent??0}%`} as CSSProperties} role="img" aria-label={percent===null?'Avance no disponible':`Avance de ruta: ${percent}%`}><strong>{percent===null?'—':percent+'%'}</strong></div>
     <div className={styles.metricFeatureDetails}><strong>{position?.title??'Sin ruta asignada'}</strong><small>{position?.done===null||!position?'Consulta las lecciones de tu ruta':`${position.done} de ${position.total} lecciones`}</small></div>
     <LineIcon kind="navigate"/>
    </div>
   </Link>
   {[
    {label:'Competencias',value:data.evidenceUnavailable?'—':String(data.strengths.length),note:'Fortalezas con evidencia revisada',icon:'competency',to:'/competencies'},
    {label:'Certificados',value:data.certificates===null?'—':String(data.certificates),note:'Conseguidos con los requisitos aplicables',icon:'certificate',to:'/certificates'},
   ].map(({label,value,note,icon,to})=><Link prefetch={false} className={`${styles.metric} ${styles.metricLink}`} href={to} key={label}>
    <div className={styles.metricTitle}><span>{label}</span><span className={styles.metricIcon}><LineIcon kind={icon}/></span></div>
    <strong>{value}</strong><small>{note}</small><span className={styles.metricChevron}><LineIcon kind="navigate" size={16}/></span>
   </Link>)}
  </section>

  <div className={styles.hubColumns}>
   <section className={styles.panel} aria-labelledby="ox3-skills-title">
    <div className={styles.sectionHeading}><h2 id="ox3-skills-title">Tus competencias</h2><Link prefetch={false} href="/competencies" className={styles.sectionLink}>Ver todas <LineIcon kind="navigate" size={16}/></Link></div>
    {competencies.length?<div className={styles.skillsGrid}>{competencies.map(c=><div key={c.name} className={styles.skillTile}>
     <div className={styles.skillRing} role="img" aria-label={`${c.name}: nivel ${c.level} de 4, con ${c.count} evidencias`} style={{'--orbit-percent':`${c.level*25}%`} as CSSProperties}><strong>{c.level}/4</strong></div>
     <span>{c.name}</span>
    </div>)}</div>:<p className={styles.muted}>{data.evidenceUnavailable?'No pudimos consultar tus competencias.':'Los anillos aparecerán con al menos tres evidencias revisadas por competencia.'}</p>}
    <p className={styles.disclaimer}>Nivel validado de 0 a 4; el anillo representa la escala de nivel, no certificación ni porcentaje de aprendizaje.</p>
   </section>
   <section className={styles.panel} aria-labelledby="ox3-route-title">
    <div className={styles.sectionHeading}><h2 id="ox3-route-title">Tu ruta actual</h2></div>
    <div className={styles.routeCard}><span className={styles.routeIcon}><LineIcon kind="academy" size={24}/></span>
     <div><strong>{position?.title??'Sin ruta activa'}</strong>
     <p className={styles.muted}>{position?.done===null||!position?'Explora posiciones y rutas disponibles':`${position.done} de ${position.total} lecciones realizadas`}</p></div>
     <Link prefetch={false} href={href} aria-label="Abrir ruta actual"><LineIcon kind="navigate"/></Link>
    </div>
    {percent!==null&&<progress max={100} value={percent} aria-label="Porcentaje de ruta actual"/>}
    <Link prefetch={false} href={href} className={styles.sectionLink}>Ir a mi aprendizaje <LineIcon kind="navigate" size={16}/></Link>
   </section>
  </div>

  <section aria-labelledby="ox3-shortcuts-title">
   <div className={styles.sectionHeading}><h2 id="ox3-shortcuts-title">Accesos rápidos</h2></div>
   <nav className={styles.shortcuts} aria-label="Accesos a módulos funcionales">{links.map(([title,url,icon,description])=>
    <Link className={styles.shortcut} prefetch={false} key={title} href={url}><span className={styles.shortcutIcon}><LineIcon kind={icon} size={24}/></span><strong>{title}</strong><small className={styles.muted}>{description}</small></Link>)}
   </nav>
  </section>

  <div className={styles.hubColumns}>
   <section className={styles.panel} aria-labelledby="ox3-activity-title">
    <div className={styles.sectionHeading}><h2 id="ox3-activity-title">Actividad reciente</h2><Link prefetch={false} href="/notifications" className={styles.sectionLink}>Avisos <LineIcon kind="navigate" size={16}/></Link></div>
    {activityRows.length?<ul className={styles.activityList}>{activityRows.map(row=><li key={row.id}>
     <span className={styles.activityIcon}><LineIcon kind={row.icon}/></span><span><small>{row.kind}</small><Link prefetch={false} href={row.href}>{row.title}</Link></span>
    </li>)}</ul>:<p className={styles.muted}>Aún no hay actividad verificable para mostrar.</p>}
   </section>
   <section className={styles.panel} aria-labelledby="ox3-courses-title">
    <div className={styles.sectionHeading}><h2 id="ox3-courses-title">Continúa tus cursos</h2><Link prefetch={false} href="/courses" className={styles.sectionLink}>Catálogo <LineIcon kind="navigate" size={16}/></Link></div>
    {courseRows.length?<ul className={styles.courseList}>{courseRows.map(course=><li key={course.href}>
     <Link prefetch={false} href={course.href}>{course.title}</Link><div className={styles.actionProgress}><progress max={100} value={course.percent} aria-label={`Lectura de ${course.title}`}/><strong>{course.read}/{course.total}</strong></div>
    </li>)}</ul>:<p className={styles.muted}>{data.courses?.status==='unavailable'?'No pudimos consultar los cursos.':'Cuando retomes un curso publicado, aparecerá aquí.'}</p>}
    <p className={styles.disclaimer}>La lectura registrada no equivale a acreditar una competencia.</p>
   </section>
  </div>

  <section className={styles.panel} aria-labelledby="ox3-focus-title"><div className={styles.sectionHeading}><h2 id="ox3-focus-title">Tu espacio de concentración</h2><span className={styles.eyebrow}>MODO FOCUS</span></div>
   <FocusSession routeHref={href} simulatorEnabled={prisma}/>
  </section>
  {prisma&&<section className={styles.panel}><span className={styles.eyebrow}>GARCILOGA PRISMA</span><h2>Aprende de tus decisiones</h2><p className={styles.muted}>Retoma tus simulaciones y reflexiones. Una decisión simulada no certifica competencias.</p><Link prefetch={false} className={styles.button} href="/detroid">Abrir Prisma →</Link></section>}
  <details className={styles.panel}><summary>Herramientas y análisis de mi desarrollo</summary>{details}</details>
 </div>;
}
