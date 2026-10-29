import Link from 'next/link';
import type {CSSProperties} from 'react';
import type {StudentHomeData} from './student-home';
import LineIcon from '../components/line-icon';
import {detroidEnabled} from '../../lib/detroid/server';
import styles from '../components/orbit-surface.module.css';

/** Compact personal home. Existing full learning tools remain accessible below. */
export default function OrbitHome({data,details}:{data:StudentHomeData;details:React.ReactNode}){
 const position=data.position,progress=position?.percent;
 const percent=typeof progress==='number'&&Number.isFinite(progress)&&progress>=0&&progress<=100?progress:null;
 const href=position?.nextHref??data.pickPositionHref;
 const prisma=detroidEnabled();
 const links=[['Academia',data.pickPositionHref,'learning','Continúa tu formación'],['Personas','/pasaporte','people','Tu desarrollo y evidencias'],['Equipos','/teams','people','Tu estructura autorizada'],['Analítica','/analytics','learning','Comprende tu avance'],...(prisma?[['Prisma','/detroid','learning','Explora decisiones simuladas']]:[])];
 return <div className={styles.surface} data-experience="orbit-x">
  <header className={`${styles.hero} ${styles.heroDesktop}`}><div className={styles.heroCopy}><p className={styles.eyebrow}>GARCILOGA · {data.dateLabel}</p>
   <h1>{data.greeting}, <span translate="no">{data.name}</span>.</h1>
   <p className={styles.muted}>Tu próximo paso conecta aprendizaje, práctica y desarrollo profesional.</p>
   <div className={styles.actions}><Link className={styles.button} prefetch={false} href={href}>{position?.nextTitle?'Continuar aprendizaje':'Explorar mi ruta'} →</Link><Link prefetch={false} className={styles.button} href="/analytics">Ver mi avance</Link></div>
   </div><aside className={styles.heroSpotlight} aria-label="Tu siguiente paso"><span className={styles.heroSpotlightLabel}>TU AVANCE PROFESIONAL</span><strong>{percent===null?'—':percent+'%'}</strong><p>{percent===null?'Avance de ruta no disponible':position?.title??'Mi ruta de desarrollo'}</p><Link prefetch={false} href={href}>Continuar ahora <LineIcon kind="navigate" size={16}/></Link></aside></header>
  <section className={styles.metrics} aria-label="Indicadores personales">
   <Link prefetch={false} href={href} className={`${styles.metric} ${styles.metricLink} ${styles.metricFeature}`} aria-label="Consultar avance y continuar mi ruta">
    <div className={styles.metricTitle}><span>Mi avance de ruta</span><span className={styles.metricIcon}><LineIcon kind="progress"/></span></div>
    <div className={styles.metricFeaturedContent}>
     <div className={styles.metricRing} style={{'--orbit-percent':`${percent??0}%`} as CSSProperties} role="img" aria-label={percent===null?'Avance no disponible':`Avance de ruta: ${percent}%`}>
      <strong>{percent===null?'—':percent+'%'}</strong>
     </div>
     <div className={styles.metricFeatureDetails}><strong>{position?.title??'Sin ruta asignada'}</strong><small>{position?.done===null||!position?'Consulta las lecciones de tu ruta':`${position.done} de ${position.total} lecciones`}</small></div>
     <LineIcon kind="navigate"/>
    </div>
   </Link>
   {[
    {label:'Lecciones',value:position?.done==null?'—':position.done+'/'+position.total,note:'Completadas en tu ruta',icon:'learning',to:href},
    {label:'Competencias',value:data.evidenceUnavailable?'—':String(data.strengths.length),note:'Fortalezas con evidencia revisada',icon:'competency',to:'/competencies'},
    {label:'Certificados',value:data.certificates===null?'—':String(data.certificates),note:'Obtenidos en tu ruta',icon:'certificate',to:'/certificates'},
    ...(prisma?[{label:'Prisma',value:'Continuar',note:'Explora tus decisiones',icon:'progress',to:'/detroid'}]:[]),
   ].map(({label,value,note,icon,to})=><Link prefetch={false} className={`${styles.metric} ${styles.metricLink}`} href={to} key={label}>
    <div className={styles.metricTitle}><span>{label}</span><span className={styles.metricIcon}><LineIcon kind={icon}/></span></div>
    <strong>{value}</strong><small>{note}</small><span className={styles.metricChevron}><LineIcon kind="navigate" size={16}/></span>
   </Link>)}
  </section>
  <div className={styles.grid}>
   <section className={styles.panel}><p className={styles.eyebrow}>CONTINUAR DONDE QUEDASTE</p><h2>{position?.nextTitle??(data.learningUnavailable?'Ruta no disponible':'Tu siguiente actividad')}</h2><p className={styles.muted}>{position?.title??'Elige el puesto que quieres desarrollar.'}</p>
    {percent!==null?<><progress max={100} value={percent} aria-label="Avance de mi ruta"/><p>{position?.done} de {position?.total} lecciones · {percent}%</p></>:<p>Sin datos de progreso disponibles.</p>}<Link className={styles.button} prefetch={false} href={href}>Abrir mi ruta →</Link>
   </section>
   <section className={styles.panel}><p className={styles.eyebrow}>PENDIENTES Y ALERTAS</p><h2>{data.unread===null?'Consulta tus notificaciones':data.unread+' avisos sin leer'}</h2><p className={styles.muted}>Revisa las actividades y comunicaciones disponibles para tu cuenta.</p><Link prefetch={false} className={styles.button} href="/notifications">Consultar avisos →</Link></section>
  </div>
  <section><h2>Tus módulos</h2><nav className={styles.shortcuts} aria-label="Accesos a los módulos">{links.map(([title,url,icon,description])=><Link className={styles.shortcut} prefetch={false} key={title} href={url}><LineIcon kind={icon}/><strong>{title}</strong><small className={styles.muted}>{description}</small></Link>)}</nav></section>
  {prisma&&<section className={styles.panel}><p className={styles.eyebrow}>GARCILOGA PRISMA</p><h2>Aprende de tus decisiones</h2><p className={styles.muted}>Retoma las simulaciones disponibles y consulta tus reflexiones. La experiencia simulada se mantiene separada de las competencias validadas.</p><Link prefetch={false} className={styles.button} href="/detroid">Abrir Prisma →</Link></section>}
  <section className={styles.panel}><h2>Actividad reciente</h2>{data.notices.length?<ul>{data.notices.slice(0,3).map(n=><li key={n.id}><Link prefetch={false} href={n.href}>{n.title}</Link></li>)}</ul>:<p className={styles.muted}>No hay novedades disponibles para mostrar.</p>}</section>
  <details className={styles.panel}><summary>Herramientas de mi desarrollo</summary>{details}</details>
 </div>;
}
