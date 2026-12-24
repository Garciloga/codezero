import 'server-only';
import Link from 'next/link';
import {Suspense} from 'react';
import HorizonteStage from '../horizonte/stage';
import InicioTimeClock from '../inicio/time-clock-widget';
import LineIcon from "../components/line-icon";
import s from './mobile-workday.module.css';
import PocketModules from './pocket-modules';
import type {PocketTeamRole} from '../../lib/pocket/team-modules.mjs';
import PocketLeavePreview from './pocket-leave-preview';
import {localeContext} from '../../lib/localization/server';
import {pocketHomeText} from '../../lib/horizonte/pocket-home';

export default async function MobileWorkday({organizationId,userId,organizationName,paidTimeTracking,canViewTimeTracking,canViewTimeOff,canRequestTimeOff,canManageTimeOff,canEditTimeTracking=false,teamRole=null,firstName}:{
 organizationId:string|null;userId:string;organizationName:string|null;paidTimeTracking:boolean;canViewTimeTracking:boolean;canViewTimeOff:boolean;canRequestTimeOff:boolean;canManageTimeOff:boolean;canEditTimeTracking?:boolean;teamRole?:PocketTeamRole|null;firstName:string;
}){
 const t=pocketHomeText((await localeContext()).locale);
 // A visible card is not an entitlement: the existing server-side attendance
 // and leave pages enforce membership, employee identity and module access.
 const attendanceHref=organizationId&&canViewTimeTracking
  ?'/asistencia?empresa='+encodeURIComponent(organizationId):null;
 const leaveHref=organizationId&&canViewTimeOff
  ?'/time-off?empresa='+encodeURIComponent(organizationId)+'&origen=pocket'+(canRequestTimeOff?'#leave-new-title':''):null;
 return <div className={s.workday}>
  <header className={s.heading} data-hz-desktop>
   <div className={s.headingTop}>
    <span className={s.brand}>GARCILOGA <strong>POCKET</strong></span>
    {organizationName?<span className={s.company} translate="no">{organizationName}</span>:<span className={s.company}>{t("Mi espacio personal")}</span>}
   </div>
   <p className={s.overline}>{t("Tu espacio de trabajo")}</p>
   <h1>{t("¡Hola,")} {firstName}!</h1>
   <p>{t("Tu jornada, tus gestiones y tus módulos, en un solo lugar.")}</p>
  </header>

  <nav data-hz-desktop className={s.sectionNav} aria-label={t("Secciones de Garciloga Pocket")}>
   <a href="#pocket-clockin-title">{t("Jornada")}</a>
   {leaveHref&&<a href="#pocket-timeoff-title">{t("Ausencias")}</a>}
   <a href="#pocket-modules-title">{t("Módulos")}</a>
  </nav>

  {leaveHref&&<section id="pocket-timeoff-title" className={s.absenceSection} aria-labelledby="pocket-timeoff-heading">
    <Link prefetch={false} className={s.absenceAction} href={leaveHref}>
     <span className={s.absenceIcon} aria-hidden="true"><LineIcon kind="approval" size={20}/></span>
     <span className={s.absenceCopy}><strong id="pocket-timeoff-heading">{t(canRequestTimeOff?'Solicitar días':canManageTimeOff?'Administrar ausencias':'Consultar mis días')}</strong><small>{t(canRequestTimeOff?'Vacaciones, permisos e incapacidades · saldos y seguimiento':'Saldos e historial en modo solo consulta')}</small></span>
     <span className={s.arrow} aria-hidden="true">→</span>
    </Link>
  </section>}

  <section className={s.attendance} aria-labelledby="pocket-clockin-title">
   <div className={s.sectionHeading} data-hz-desktop>
    <div><span className={s.kicker}>{t("Hoy")}</span><h2 id="pocket-clockin-title">Clock In <span>{t("en vivo")}</span></h2></div>
    {attendanceHref&&<Link className={s.secondaryLink} prefetch={false} href={attendanceHref}>{t("Ver historial")}</Link>}
   </div>
   <div className={s.clockSurface}>
   <HorizonteStage name={firstName} organizationName={organizationName}>
    <Suspense fallback={<p className={s.clockPending} role="status">{t("Consultando tu jornada…")}</p>}>
     <InicioTimeClock organizationId={organizationId} userId={userId} showUnavailable strictOrganization/>
    </Suspense>
   </HorizonteStage>
   </div>
   <p className={s.footnote} data-hz-desktop>{t("Las marcas y el contador provienen del control de asistencia real. Si no aparece tu reloj, tu organización debe habilitar tu ficha de empleado o modalidad de registro.")}</p>
  </section>

  {canViewTimeOff&&organizationId&&<PocketLeavePreview key={organizationId} organizationId={organizationId}/>}

  <section className={s.quickSection} aria-labelledby="pocket-today-title">
   <div className={s.sectionHeading}><div><span className={s.kicker}>{t("Atajos")}</span><h2 id="pocket-today-title">{t("Accesos rápidos")}</h2></div></div>
   <div className={s.quickGrid}>
    <Link href="/mobile/progreso" prefetch={false}><span aria-hidden="true"><LineIcon kind="analytics" size={20}/></span><strong>{t("Mi progreso")}</strong><small>{t("Consulta tus avances")}</small></Link>
    <Link href="/notifications" prefetch={false}><span aria-hidden="true"><LineIcon kind="bell" size={20}/></span><strong>{t("Mis avisos")}</strong><small>{t("Notificaciones recientes")}</small></Link>
    <Link href="/mobile/decisiones" prefetch={false}><span aria-hidden="true"><LineIcon kind="prisma" size={20}/></span><strong>Prisma</strong><small>{t("Mis decisiones")}</small></Link>
    <Link href="/pasaporte" prefetch={false}><span aria-hidden="true"><LineIcon kind="passport" size={20}/></span><strong>{t("Mi pasaporte")}</strong><small>{t("Competencias y logros")}</small></Link>
   </div>
  </section>

  <section data-hz-desktop className={s.modulesSection} aria-labelledby="pocket-modules-title">
   <div className={s.sectionHeading}><div><span className={s.kicker}>{t("Tu espacio")}</span><h2 id="pocket-modules-title">{t("Módulos")}</h2></div></div>
   <p className={s.modulesIntro}>{t("Tus accesos de Garciloga en un solo lugar. Los módulos empresariales conservan sus validaciones de acceso.")}</p>
   <PocketModules organizationId={organizationId} paidTimeTracking={paidTimeTracking} canViewTimeTracking={canViewTimeTracking} canViewTimeOff={canViewTimeOff} canRequestTimeOff={canRequestTimeOff} canManageTimeOff={canManageTimeOff} canEditTimeTracking={canEditTimeTracking} teamRole={teamRole}/>
  </section>
 </div>;
}
