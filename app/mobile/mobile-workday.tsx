import 'server-only';
import Link from 'next/link';
import {Suspense} from 'react';
import InicioTimeClock from '../inicio/time-clock-widget';
import LineIcon from "../components/line-icon";
import s from './mobile-workday.module.css';
import PocketModules from './pocket-modules';
import type {PocketTeamRole} from '../../lib/pocket/team-modules.mjs';
import PocketLeavePreview from './pocket-leave-preview';

export default function MobileWorkday({organizationId,userId,organizationName,paidTimeTracking,canViewTimeTracking,canViewTimeOff,canRequestTimeOff,canManageTimeOff,canEditTimeTracking=false,teamRole=null,firstName}:{
 organizationId:string|null;userId:string;organizationName:string|null;paidTimeTracking:boolean;canViewTimeTracking:boolean;canViewTimeOff:boolean;canRequestTimeOff:boolean;canManageTimeOff:boolean;canEditTimeTracking?:boolean;teamRole?:PocketTeamRole|null;firstName:string;
}){
 // A visible card is not an entitlement: the existing server-side attendance
 // and leave pages enforce membership, employee identity and module access.
 const attendanceHref=organizationId&&canViewTimeTracking
  ?'/asistencia?empresa='+encodeURIComponent(organizationId):null;
 const leaveHref=organizationId&&canViewTimeOff
  ?'/time-off?empresa='+encodeURIComponent(organizationId)+'&origen=pocket'+(canRequestTimeOff?'#leave-new-title':''):null;
 return <div className={s.workday}>
  <header className={s.heading}>
   <div className={s.headingTop}>
    <span className={s.brand}>GARCILOGA <strong>POCKET</strong></span>
    {organizationName?<span className={s.company} translate="no">{organizationName}</span>:<span className={s.company}>Mi espacio personal</span>}
   </div>
   <p className={s.overline}>Tu espacio de trabajo</p>
   <h1>¡Hola, {firstName}!</h1>
   <p>Tu jornada, tus gestiones y tus módulos, en un solo lugar.</p>
  </header>

  <nav className={s.sectionNav} aria-label="Secciones de Garciloga Pocket">
   <a href="#pocket-clockin-title">Jornada</a>
   <a href="#pocket-timeoff-title">Ausencias</a>
   <a href="#pocket-modules-title">Módulos</a>
  </nav>

  <section id="pocket-timeoff-title" className={s.absenceSection} aria-labelledby="pocket-timeoff-heading">
   {leaveHref?
    <Link prefetch={false} className={s.absenceAction} href={leaveHref}>
     <span className={s.absenceIcon} aria-hidden="true"><LineIcon kind="approval" size={20}/></span>
     <span className={s.absenceCopy}><strong id="pocket-timeoff-heading">{canRequestTimeOff?'Solicitar días':canManageTimeOff?'Administrar ausencias':'Consultar mis días'}</strong><small>{canRequestTimeOff?'Vacaciones, permisos e incapacidades · saldos y seguimiento':'Saldos e historial en modo solo consulta'}</small></span>
     <span className={s.arrow} aria-hidden="true">→</span>
    </Link>:
    canManageTimeOff&&organizationId?
    <Link prefetch={false} className={s.absenceAction} href={'/time-off?empresa='+encodeURIComponent(organizationId)+'&origen=pocket'}>
     <span className={s.absenceIcon} aria-hidden="true"><LineIcon kind="approval" size={20}/></span>
     <span className={s.absenceCopy}><strong id="pocket-timeoff-heading">Administrar ausencias</strong><small>Configura políticas y revisa solicitudes. Para solicitar necesitas una ficha de empleado.</small></span>
     <span className={s.arrow} aria-hidden="true">→</span>
    </Link>:
    <div className={s.absenceActionUnavailable} aria-disabled="true">
     <span className={s.absenceIcon} aria-hidden="true"><LineIcon kind="approval" size={20}/></span>
     <span className={s.absenceCopy}><strong id="pocket-timeoff-heading">Solicitar días</strong><small>{paidTimeTracking?'Tu empresa debe vincular tu ficha de empleado para solicitar.':'Disponible al habilitar Time Tracking en tu organización.'}</small></span>
     <span className={s.pendingPill}>No habilitado</span>
    </div>}
  </section>

  <section className={s.attendance} aria-labelledby="pocket-clockin-title">
   <div className={s.sectionHeading}>
    <div><span className={s.kicker}>Hoy</span><h2 id="pocket-clockin-title">Clock In <span>en vivo</span></h2></div>
    {attendanceHref&&<Link className={s.secondaryLink} prefetch={false} href={attendanceHref}>Ver historial</Link>}
   </div>
   <div className={s.clockSurface}>
    <Suspense fallback={<p className={s.clockPending} role="status">Consultando tu jornada…</p>}>
     <InicioTimeClock organizationId={organizationId} userId={userId} showUnavailable strictOrganization/>
    </Suspense>
   </div>
   <p className={s.footnote}>Las marcas y el contador provienen del control de asistencia real. Si no aparece tu reloj, tu organización debe habilitar tu ficha de empleado o modalidad de registro.</p>
  </section>

  {canViewTimeOff&&organizationId&&<PocketLeavePreview key={organizationId} organizationId={organizationId}/>}

  <section className={s.quickSection} aria-labelledby="pocket-today-title">
   <div className={s.sectionHeading}><div><span className={s.kicker}>Atajos</span><h2 id="pocket-today-title">Accesos rápidos</h2></div></div>
   <div className={s.quickGrid}>
    <Link href="/mobile/progreso" prefetch={false}><span aria-hidden="true"><LineIcon kind="analytics" size={20}/></span><strong>Mi progreso</strong><small>Consulta tus avances</small></Link>
    <Link href="/notifications" prefetch={false}><span aria-hidden="true"><LineIcon kind="bell" size={20}/></span><strong>Mis avisos</strong><small>Notificaciones recientes</small></Link>
    <Link href="/mobile/decisiones" prefetch={false}><span aria-hidden="true"><LineIcon kind="prisma" size={20}/></span><strong>Prisma</strong><small>Mis decisiones</small></Link>
    <Link href="/pasaporte" prefetch={false}><span aria-hidden="true"><LineIcon kind="passport" size={20}/></span><strong>Mi pasaporte</strong><small>Competencias y logros</small></Link>
   </div>
  </section>

  <section className={s.modulesSection} aria-labelledby="pocket-modules-title">
   <div className={s.sectionHeading}><div><span className={s.kicker}>Tu espacio</span><h2 id="pocket-modules-title">Módulos</h2></div></div>
   <p className={s.modulesIntro}>Tus accesos de Garciloga en un solo lugar. Los módulos empresariales conservan sus validaciones de acceso.</p>
   <PocketModules organizationId={organizationId} paidTimeTracking={paidTimeTracking} canViewTimeTracking={canViewTimeTracking} canViewTimeOff={canViewTimeOff} canRequestTimeOff={canRequestTimeOff} canManageTimeOff={canManageTimeOff} canEditTimeTracking={canEditTimeTracking} teamRole={teamRole}/>
  </section>
 </div>;
}
