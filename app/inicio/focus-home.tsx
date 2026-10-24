import Link from 'next/link';
import {mobileToolboxPaused} from '../../lib/mobile-release';
import LocalizedContent from '../components/localization/server';
import type {ReactNode} from 'react';
import type {StudentHomeData} from './student-home';
import FocusSession from '../components/focus-session';
import LineIcon from '../components/line-icon';
import HomePersonalizer from '../components/home-personalizer';
import {situationSimulatorEnabled} from '../../lib/situation-simulator';

export default function FocusHome({data,details,dashboard}:{data:StudentHomeData;details:ReactNode;dashboard?:ReactNode}){
  const position=data.position;
  const href=position?.nextHref??data.pickPositionHref;
  const unavailable=data.learningUnavailable||position?.percent===null;
  const title=unavailable?'Retoma tu ruta':position?.nextTitle??(position&&position.done===position.total?'Tu ruta está completa':'Elige tu próximo puesto');
  return <LocalizedContent><HomePersonalizer><div className="gx-home" data-experience="enfoque">
    <header className="gx-heading gx-executive-hero"><p className="gx-eyebrow">HOY · {data.dateLabel}</p><h1>Hola, <span translate="no">{data.name}</span>.</h1><p className="gx-hero-lead">Tu aprendizaje de hoy construye las oportunidades de mañana.</p><span className="gx-role"><LineIcon kind="learning"/>{position?.title??'Tu desarrollo profesional'}</span></header>
    <section id="gx-home-overview" tabIndex={-1} className="gx-kpis" aria-label="Resumen de tu avance">
      <article className="gx-kpi"><span className="gx-kpi-icon"><LineIcon kind="learning"/></span><div><h2>Progreso de tu ruta</h2><strong>{typeof position?.percent==='number'?`${position.percent}%`:'—'}</strong>{typeof position?.percent==='number'?<progress max={100} value={position.percent} aria-label="Avance de tu ruta"/>:<p>Sin avance todavía</p>}</div></article>
      <article className="gx-kpi"><span className="gx-kpi-icon"><LineIcon kind="task"/></span><div><h2>Lecciones</h2><strong>{position?.done!=null?`${position.done}/${position.total}`:'—'}</strong><p>completadas</p></div></article>
      <article className="gx-kpi"><span className="gx-kpi-icon"><LineIcon kind="certificate"/></span><div><h2>Certificados</h2><strong>{data.certificates??'—'}</strong><p>obtenidos</p></div></article>
      <article className="gx-kpi"><span className="gx-kpi-icon"><LineIcon kind="people"/></span><div><h2>Fortalezas</h2><strong>{data.evidenceUnavailable?'—':data.strengths.length}</strong><p>{data.evidenceUnavailable?'Competencias no disponibles':'competencias comprobadas'}</p></div></article>
    </section>
    <div className="gx-home-layout">
      <section className="gx-mission" aria-labelledby="mission-title"><span className="gx-mission-icon"><LineIcon kind="task"/></span><p className="gx-eyebrow">{position?'CONTINÚA TU RUTA':'EMPIEZA AQUÍ'}</p><h2 id="mission-title" tabIndex={-1}>{title}</h2><p>{unavailable?'El avance no está disponible en este momento. Abre tu ruta para volver a consultarlo.':position?'Un paso a la vez. Aprende, practica y construye evidencia de lo que sabes hacer.':'Selecciona el puesto para el que te quieres preparar y descubre su programa.'}</p><Link prefetch={false} className="gx-button" href={href}>{unavailable?'Ver mi ruta':position?.nextTitle?'Continuar':'Explorar mi ruta'} <span aria-hidden="true">→</span></Link></section>
      <FocusSession routeHref={href} simulatorEnabled={situationSimulatorEnabled()}/>
    </div>
    <section className="gx-progress" aria-labelledby="focus-progress-title"><div><h2 id="focus-progress-title">Tu avance, a tu ritmo</h2><p>{position?.done!=null?`${position.done} de ${position.total} lecciones completadas`:position?'Avance no disponible':'Tu progreso aparecerá al comenzar una ruta.'}</p></div>{typeof position?.percent==='number'?<><strong>{position.percent}%</strong><progress max={100} value={position.percent} aria-label="Lecciones completadas de tu ruta"/></>:null}</section>
    <nav className="gx-destinations" aria-label="Tus espacios de aprendizaje"><Link prefetch={false} href="/practicar"><span className="gx-icon"><LineIcon kind="task"/></span><div><h2>Practicar</h2><p>Casos, decisiones y nuevas perspectivas.</p></div><span aria-hidden="true">↗</span></Link><Link prefetch={false} href="/pasaporte"><span className="gx-icon"><LineIcon kind="certificate"/></span><div><h2>Mi desarrollo</h2><p>Habilidades, proyectos y evidencias.</p></div><span aria-hidden="true">↗</span></Link></nav>
    <nav className="gx-executive-links" aria-label="Explora tu desarrollo"><Link href="/competencies"><span className="gx-icon"><LineIcon kind="learning"/></span><div><strong>Mis competencias</strong><small>Descubre tus fortalezas</small></div><span aria-hidden="true">→</span></Link><Link href="/oportunidades"><span className="gx-icon"><LineIcon kind="task"/></span><div><strong>Mis oportunidades</strong><small>Encuentra tu próximo paso</small></div><span aria-hidden="true">→</span></Link><Link href="/certificates"><span className="gx-icon"><LineIcon kind="certificate"/></span><div><strong>Mis certificados</strong><small>Comparte tus logros</small></div><span aria-hidden="true">→</span></Link></nav>
    {!mobileToolboxPaused() && <div className="gx-mobile-hub-entry"><Link prefetch={false} href="/mobile">Abrir Centro móvil · Pocket Coach, evidencias y herramientas →</Link></div>}
    <div className="gx-quiet-links"><Link href="/notifications">{data.unread===null?'Consultar avisos':data.unread?`${data.unread} avisos por leer`:'Estás al día con tus avisos'}</Link><Link href="/role-training/career-map">Mi mapa de carrera</Link></div>
    {dashboard}
    <details className="gx-details"><summary>Ver mi panel detallado</summary><div className="gx-detail-content">{details}</div></details>
  </div></HomePersonalizer></LocalizedContent>;
}
