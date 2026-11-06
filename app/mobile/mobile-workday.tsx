import 'server-only';
import Link from 'next/link';
import {Suspense} from 'react';
import InicioTimeClock from '../inicio/time-clock-widget';
import s from './mobile-workday.module.css';

type ModuleEntry={title:string;description:string;icon:string;href:string|null;hint?:string};

export default function MobileWorkday({organizationId,userId,organizationName,paidTimeTracking,firstName}:{
 organizationId:string|null;userId:string;organizationName:string|null;paidTimeTracking:boolean;firstName:string;
}){
 // A visible card is not an entitlement: the existing server-side attendance
 // and leave pages enforce membership, employee identity and module access.
 const attendanceHref=organizationId&&paidTimeTracking
  ?'/asistencia?empresa='+encodeURIComponent(organizationId):null;
 const leaveHref=organizationId&&paidTimeTracking
  ?'/asistencia/ausencias?empresa='+encodeURIComponent(organizationId):null;
 const modules:ModuleEntry[]=[
  {title:'Clock In',description:'Registra tu entrada, descansos y salida.',icon:'◷',href:'#pocket-clockin-title'},
  {title:'Time Tracking',description:'Revisa tus jornadas y tu asistencia.',icon:'◴',href:attendanceHref,hint:attendanceHref?undefined:'Requiere asistencia empresarial'},
  {title:'Time Off',description:'Vacaciones, permisos y solicitudes.',icon:'▦',href:leaveHref,hint:leaveHref?undefined:'Requiere Time Tracking empresarial'},
  {title:'Documentos',description:'Expediente laboral y políticas.',icon:'▤',href:null,hint:'Pendiente de habilitación'},
  {title:'Prisma',description:'Tus escenarios y decisiones.',icon:'◇',href:'/mobile/decisiones'},
  {title:'Mi progreso',description:'Evolución y seguimiento personal.',icon:'▥',href:'/mobile/progreso'},
  {title:'Academia',description:'Aprendizaje y práctica.',icon:'✧',href:'/practicar'},
  {title:'Notificaciones',description:'Avisos y novedades de tu cuenta.',icon:'◉',href:'/notifications'},
 ];
 return <div className={s.workday}>
  <header className={s.heading}>
   <div className={s.headingTop}>
    <span className={s.brand}>GARCILOGA <strong>POCKET</strong></span>
    {organizationName?<span className={s.company} translate="no">{organizationName}</span>:<span className={s.company}>Mi espacio personal</span>}
   </div>
   <p className={s.overline}>TU ESPACIO DE TRABAJO</p>
   <h1>¡Hola, {firstName}!</h1>
   <p>Tu jornada, tus gestiones y tus módulos, en un solo lugar.</p>
  </header>

  <nav className={s.sectionNav} aria-label="Secciones de Garciloga Pocket">
   <a href="#pocket-clockin-title">Jornada</a>
   <a href="#pocket-timeoff-title">Ausencias</a>
   <a href="#pocket-modules-title">Módulos</a>
  </nav>

  <section className={s.attendance} aria-labelledby="pocket-clockin-title">
   <div className={s.sectionHeading}>
    <div><span className={s.kicker}>01 · MI JORNADA</span><h2 id="pocket-clockin-title">Clock In <span>en vivo</span></h2></div>
    {attendanceHref&&<Link className={s.secondaryLink} prefetch={false} href={attendanceHref}>Ver historial</Link>}
   </div>
   <div className={s.clockSurface}>
    <Suspense fallback={<p className={s.clockPending} role="status">Consultando tu jornada…</p>}>
     <InicioTimeClock organizationId={organizationId} userId={userId}/>
    </Suspense>
   </div>
   <p className={s.footnote}>Las marcas y el contador provienen del control de asistencia real. Si no aparece tu reloj, tu organización debe habilitar tu ficha de empleado o modalidad de registro.</p>
  </section>

  <section id="pocket-timeoff-title" className={s.absenceSection} aria-labelledby="pocket-timeoff-heading">
   {leaveHref?
    <Link prefetch={false} className={s.absenceAction} href={leaveHref}>
     <span className={s.absenceIcon} aria-hidden="true">▦</span>
     <span className={s.absenceCopy}><strong id="pocket-timeoff-heading">Solicitar ausencia</strong><small>Vacaciones, permisos e incapacidades · saldos y seguimiento</small></span>
     <span className={s.arrow} aria-hidden="true">→</span>
    </Link>:
    <div className={s.absenceActionUnavailable} aria-disabled="true">
     <span className={s.absenceIcon} aria-hidden="true">▦</span>
     <span className={s.absenceCopy}><strong id="pocket-timeoff-heading">Solicitar ausencia</strong><small>Disponible al activar Time Tracking y vincularte a una empresa autorizada.</small></span>
     <span className={s.pendingPill}>No habilitado</span>
    </div>}
  </section>

  <section className={s.quickSection} aria-labelledby="pocket-today-title">
   <div className={s.sectionHeading}><div><span className={s.kicker}>02 · ACCESOS RÁPIDOS</span><h2 id="pocket-today-title">Resumen de hoy</h2></div></div>
   <div className={s.quickGrid}>
    <Link href="/mobile/progreso" prefetch={false}><span aria-hidden="true">◫</span><strong>Mi progreso</strong><small>Consulta tus avances</small></Link>
    <Link href="/notifications" prefetch={false}><span aria-hidden="true">◉</span><strong>Mis avisos</strong><small>Notificaciones recientes</small></Link>
    <Link href="/mobile/decisiones" prefetch={false}><span aria-hidden="true">◇</span><strong>Prisma</strong><small>Mis decisiones</small></Link>
    <Link href="/pasaporte" prefetch={false}><span aria-hidden="true">✧</span><strong>Mi pasaporte</strong><small>Competencias y logros</small></Link>
   </div>
  </section>

  <section className={s.modulesSection} aria-labelledby="pocket-modules-title">
   <div className={s.sectionHeading}><div><span className={s.kicker}>03 · TU ESPACIO MODULAR</span><h2 id="pocket-modules-title">Módulos</h2></div></div>
   <p className={s.modulesIntro}>Tus accesos de Garciloga en un solo lugar. Los módulos empresariales conservan sus validaciones de acceso.</p>
   <div className={s.moduleGrid}>
    {modules.map(module=>module.href?
     <Link key={module.title} href={module.href} prefetch={false} className={s.module}>
      <span className={s.moduleIcon} aria-hidden="true">{module.icon}</span>
      <strong>{module.title}</strong><small>{module.description}</small>
      <span className={s.moduleArrow} aria-hidden="true">↗</span>
     </Link>:
     <div key={module.title} className={s.moduleDisabled} aria-disabled="true">
      <span className={s.moduleIcon} aria-hidden="true">{module.icon}</span>
      <strong>{module.title}</strong><small>{module.hint??module.description}</small>
     </div>)}
   </div>
  </section>
 </div>;
}
