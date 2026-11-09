import Link from "next/link";
import {redirect} from "next/navigation";
import {Suspense} from "react";
import {accountNavigation} from "../../../lib/organization-server";
import {readPocketWorkforceAccess} from "../../../lib/pocket/workforce-access";
import {mobileToolboxPaused} from "../../../lib/mobile-release";
import {getServerUser} from "../../../lib/supabase-server";
import InicioTimeClock from "../../inicio/time-clock-widget";
import LineIcon from "../../components/line-icon";
import s from "../mobile-workday.module.css";
import "../mobile.css";

export const dynamic="force-dynamic";
export const metadata={title:"Mi jornada · Garciloga Pocket",robots:{index:false,follow:false}};

export default async function PocketJornada(){
 if(mobileToolboxPaused())redirect("/inicio");
 const {data:{user}}=await getServerUser();
 if(!user)redirect("/login");
 const account=await accountNavigation();
 if(!account||account.profile?.status!=="active")redirect("/profile");
 const organizationId=account.organization?.organization_id??null;
 const {paidTimeTracking,canViewTimeTracking,canViewTimeOff,canRequestTimeOff,canManageTimeOff}=await readPocketWorkforceAccess(organizationId);
 const leaveHref=organizationId&&canViewTimeOff?"/time-off?empresa="+encodeURIComponent(organizationId)+"&origen=pocket"+(canRequestTimeOff?"#leave-new-title":""):null;
 const attendanceHref=organizationId&&canViewTimeTracking?"/asistencia?empresa="+encodeURIComponent(organizationId):null;
 return <main className="wrap mobile-lab-page">
  <div className={s.workday} data-pocket-page="jornada">
   <header className={s.heading}>
    <Link prefetch={false} className={s.backLink} href="/mobile"><span aria-hidden="true">←</span> Inicio Pocket</Link>
    <p className={s.overline}>Garciloga Pocket · Mi jornada</p>
    <h1>Control de jornada</h1>
    <p>Registra la entrada, el descanso y la salida sin salir de tu espacio móvil.</p>
   </header>
   <section className={s.attendance} aria-labelledby="pocket-jornada-title">
    <div className={s.sectionHeading}>
     <div><span className={s.kicker}>Clock In · en vivo</span><h2 id="pocket-jornada-title">Mi contador</h2></div>
     {attendanceHref&&<Link prefetch={false} href={attendanceHref} className={s.secondaryLink}>Historial</Link>}
    </div>
    <div className={s.clockSurface}>
     <Suspense fallback={<p role="status" className={s.clockPending}>Consultando tu jornada…</p>}>
      <InicioTimeClock organizationId={organizationId} userId={user.id} showUnavailable strictOrganization/>
     </Suspense>
    </div>
    <p className={s.footnote}>Este reloj utiliza el registro de asistencia autenticado. Una conexión interrumpida no confirma una marca hasta que el servidor o la sincronización la acepta.</p>
   </section>
   <section className={s.absenceSection} aria-label="Acceso directo a Time Off">
    {leaveHref?<Link prefetch={false} href={leaveHref} className={s.absenceAction}>
     <span className={s.absenceIcon} aria-hidden="true"><LineIcon kind="approval" size={20}/></span>
     <span className={s.absenceCopy}><strong>{canRequestTimeOff?'Solicitar ausencia':canManageTimeOff?'Administrar ausencias':'Consultar ausencias'}</strong><small>{canRequestTimeOff?'Vacaciones, permisos o incapacidades · consulta tus saldos':'Consulta permitida, sin modificar solicitudes'}</small></span>
     <span className={s.arrow} aria-hidden="true">→</span>
    </Link>:canManageTimeOff&&organizationId?
    <Link prefetch={false} href={'/time-off?empresa='+encodeURIComponent(organizationId)+'&origen=pocket'} className={s.absenceAction}>
     <span className={s.absenceIcon} aria-hidden="true"><LineIcon kind="approval" size={20}/></span>
     <span className={s.absenceCopy}><strong>Administrar ausencias</strong><small>Políticas, aprobaciones y configuración empresarial.</small></span>
     <span className={s.arrow} aria-hidden="true">→</span>
    </Link>:
    <div className={s.absenceActionUnavailable} aria-disabled="true">
     <span className={s.absenceIcon} aria-hidden="true"><LineIcon kind="approval" size={20}/></span>
     <span className={s.absenceCopy}><strong>Solicitar ausencia</strong><small>{paidTimeTracking?'Tu empresa debe vincular tu ficha de empleado.':'Requiere asistencia empresarial habilitada.'}</small></span>
    </div>}
   </section>
  </div>
 </main>;
}
