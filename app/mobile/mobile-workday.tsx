import 'server-only';
import Link from 'next/link';
import {Suspense} from 'react';
import InicioTimeClock from '../inicio/time-clock-widget';
import s from './mobile-workday.module.css';

/** Daily mobile workplace. Reuses existing authenticated Clock In implementation.
 * Time Off and workforce documents are NOT live entitlements yet. Never invent a route.
 */
export default function MobileWorkday({organizationId,userId,organizationName,paidTimeTracking}:{
 organizationId:string|null;userId:string;organizationName:string|null;paidTimeTracking:boolean;
}){
 const attendanceHref=organizationId&&paidTimeTracking?
  '/asistencia?empresa='+encodeURIComponent(organizationId):null;
 return <section className={s.workday} aria-labelledby="pocket-workday-title">
   <header className={s.heading}>
     <div>
       <p className={s.overline}>GARCILOGA · MI DÍA</p>
       <h1 id="pocket-workday-title">Mi espacio de trabajo</h1>
       <p>Registra tu jornada, consulta tus gestiones y continúa con tu desarrollo desde el teléfono.</p>
       {organizationName&&<span className={s.company} translate="no">{organizationName}</span>}
     </div>
   </header>
   <section className={s.attendance} aria-labelledby="pocket-clockin-title">
     <div className={s.sectionHeading}>
       <div>
         <span className={s.kicker}>01 · TU JORNADA</span>
         <h2 id="pocket-clockin-title">Clock In <span>y Time Tracking</span></h2>
       </div>
       {attendanceHref&&<Link className={s.secondaryLink} prefetch={false} href={attendanceHref}>Mi historial</Link>}
     </div>
     <p>Entrada, descanso y salida con los registros existentes. El servidor valida tu empresa y tus permisos.</p>
     <Suspense fallback={<p role="status">Consultando tu control de asistencia…</p>}>
       <InicioTimeClock organizationId={organizationId} userId={userId}/>
     </Suspense>
     <p className={s.footnote}>Si todavía no aparece tu reloj, tu organización debe habilitar tu modalidad de asistencia o tu ficha de empleado. Las marcas no se simulan.</p>
   </section>
   <div className={s.essentials} aria-label="Gestiones fundamentales de personas">
     <section className={s.essential} aria-labelledby="pocket-timeoff-title">
       <div className={s.essentialHead}><span className={s.kicker}>02 · AUSENCIAS</span><span className={s.status}>En desarrollo</span></div>
       <h2 id="pocket-timeoff-title">Time Off</h2>
       <p>Solicitudes de vacaciones, permisos y ausencias; saldos y decisiones cuando se habilite el módulo empresarial.</p>
       <small>No admite solicitudes todavía. No se generan aprobaciones ni se modifican saldos.</small>
     </section>
     <section className={s.essential} aria-labelledby="pocket-docs-title">
       <div className={s.essentialHead}><span className={s.kicker}>03 · EXPEDIENTE</span><span className={s.status}>En desarrollo</span></div>
       <h2 id="pocket-docs-title">Mis documentos laborales</h2>
       <p>Expediente, contratos, políticas y acuses privados cuando esté activa su autorización empresarial.</p>
       <small>No se ha habilitado el expediente de empleados; tus certificados personales son independientes.</small>
     </section>
   </div>
   <nav className={s.shortcutGroup} aria-label="Otras funciones principales de la app">
     <Link prefetch={false} href="/practicar"><strong>Aprender y practicar</strong><span>Cursos y retos autorizados</span></Link>
     <Link prefetch={false} href="/pasaporte"><strong>Mi pasaporte</strong><span>Competencias y logros personales</span></Link>
     <Link prefetch={false} href="/mobile/decisiones"><strong>Mis decisiones</strong><span>Retoma escenarios guardados de Prisma</span></Link>
     <Link prefetch={false} href="/mobile/progreso"><strong>Mi progreso</strong><span>Dashboards y evolución personal</span></Link>
     <Link prefetch={false} href="/notifications"><strong>Notificaciones</strong><span>Avisos de tu cuenta</span></Link>
   </nav>
 </section>;
}
