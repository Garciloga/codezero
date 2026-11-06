import Link from "next/link";
import {redirect} from "next/navigation";
import {Suspense} from "react";
import {accountNavigation} from "../../../lib/organization-server";
import {mobileToolboxPaused} from "../../../lib/mobile-release";
import {createServerSupabase,getServerUser} from "../../../lib/supabase-server";
import InicioTimeClock from "../../inicio/time-clock-widget";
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
 const paidTimeTracking=organizationId?await (async()=>{
  const supabase=await createServerSupabase();
  const {data,error}=await supabase.rpc("has_module_access",{p_org:organizationId,p_entitlement:"time_tracking"});
  return !error&&data===true;
 })():false;
 const leaveHref=organizationId&&paidTimeTracking?"/asistencia/ausencias?empresa="+encodeURIComponent(organizationId)+"&origen=pocket":null;
 const attendanceHref=organizationId&&paidTimeTracking?"/asistencia?empresa="+encodeURIComponent(organizationId):null;
 return <main className="wrap mobile-lab-page">
  <div className={s.workday}>
   <header className={s.heading}>
    <Link prefetch={false} className={s.backLink} href="/mobile">← Inicio Pocket</Link>
    <p className={s.overline}>GARCILOGA POCKET · MI JORNADA</p>
    <h1>Control de jornada</h1>
    <p>Registra la entrada, el descanso y la salida sin salir de tu espacio móvil.</p>
   </header>
   <section className={s.attendance} aria-labelledby="pocket-jornada-title">
    <div className={s.sectionHeading}>
     <div><span className={s.kicker}>CLOCK IN · EN VIVO</span><h2 id="pocket-jornada-title">Mi contador</h2></div>
     {attendanceHref&&<Link prefetch={false} href={attendanceHref} className={s.secondaryLink}>Historial</Link>}
    </div>
    <div className={s.clockSurface}>
     <Suspense fallback={<p role="status" className={s.clockPending}>Consultando tu jornada…</p>}>
      <InicioTimeClock organizationId={organizationId} userId={user.id} showUnavailable/>
     </Suspense>
    </div>
    <p className={s.footnote}>Este reloj utiliza el registro de asistencia autenticado. Una conexión interrumpida no confirma una marca hasta que el servidor o la sincronización la acepta.</p>
   </section>
   <section className={s.absenceSection} aria-label="Acceso directo a Time Off">
    {leaveHref?<Link prefetch={false} href={leaveHref} className={s.absenceAction}>
     <span className={s.absenceIcon} aria-hidden="true">▦</span>
     <span className={s.absenceCopy}><strong>Solicitar ausencia</strong><small>Vacaciones, permisos o incapacidades · consulta tus saldos</small></span>
     <span className={s.arrow} aria-hidden="true">→</span>
    </Link>:<div className={s.absenceActionUnavailable} aria-disabled="true">
     <span className={s.absenceIcon} aria-hidden="true">▦</span>
     <span className={s.absenceCopy}><strong>Solicitar ausencia</strong><small>Tu empresa debe habilitar el módulo de asistencia y vincular tu ficha de empleado.</small></span>
    </div>}
   </section>
  </div>
 </main>;
}
