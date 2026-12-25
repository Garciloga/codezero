import LocalizedServer from "../../components/localization/server";
import Link from "next/link";
import {notFound} from "next/navigation";
import {asistenciaContext} from "../../../lib/time-tracking/page-context";
import {LeaveWorkspace} from "./workspace";
import {LeaveModuleNav} from "./module-nav";
import s from "./leave.module.css";
import e from "./executive.module.css";
import {LeaveExecutive,VacationArtwork} from "./executive";
import {CalendarDays,Plus,Settings} from "lucide-react";

export const dynamic="force-dynamic";
export default async function AusenciasPage({searchParams}:{searchParams:Promise<{empresa?:string;origen?:string;mes?:string;sucursal?:string;persona?:string;tipo?:string;estado?:string}>}){
 const {empresa,origen,mes,sucursal,persona,tipo,estado}=await searchParams;
 const fromPocket=origen==='pocket';
 const ctx=await asistenciaContext(empresa,'time_off');
 if (!ctx || !ctx.canViewTimeOff) notFound();
 // Pocket deep links must never silently fall back to another licensed tenant.
 if (fromPocket && (!empresa || ctx.organizationId!==empresa)) notFound();
 const query="?empresa="+encodeURIComponent(ctx.organizationId);
 return <LocalizedServer><main className={fromPocket?s.page:s.page+" "+e.page} data-hz-clean="secciones" data-pocket-origin={fromPocket?'true':undefined}>
  {fromPocket?<header className={s.hero} data-hz-head>
   <div className={s.eyebrow}>GARCILOGA / WORKFORCE / TIME OFF</div>
   <h1>Vacaciones y ausencias</h1>
   <p>Solicita días libres y consulta tus saldos. Las aprobaciones y políticas de empresa tienen su propio espacio.</p>
   <Link href={fromPocket?"/mobile":"/inicio"} className={s.back}>{fromPocket?"← Volver a Pocket":"Volver a Inicio"}</Link>
   {ctx.employeeId&&<Link href={"/time-off/ciclos"+query} className={s.back}>Ver mis ciclos e historial</Link>}
   {fromPocket&&<span className={s.pocketEntryLabel}>Tu información está protegida por los permisos de tu empresa.</span>}
  </header>:<header className={e.hero} data-hz-head>
   <div className={e.heroText}><span className={e.heroIcon}><CalendarDays size={32} aria-hidden="true"/></span><div><h1>Vacaciones y ausencias</h1><p>{ctx.isAdmin?"Gestiona vacaciones, permisos, incapacidades y otras ausencias de tu equipo.":"Solicita días libres, consulta tus saldos y revisa tus solicitudes."}</p><p><span translate="no">{ctx.organizationName}</span> · Time Off</p></div></div>
   <VacationArtwork/>
   <div className={e.heroActions}>{ctx.employeeId&&ctx.canEditTimeOff&&<a className={e.gold} data-hz-primary href="#leave-new-title"><Plus size={18} aria-hidden="true"/> Nueva solicitud</a>}{ctx.isAdmin&&<Link className={e.action} href={"/time-off/configuracion"+query}><Settings size={17} aria-hidden="true"/> Políticas</Link>}{ctx.employeeId&&<Link className={e.action} href={"/time-off/ciclos"+query}>Mis ciclos e historial</Link>}<Link className={e.action} href="/inicio">Inicio</Link></div>
  </header>}
  {!fromPocket&&<LeaveModuleNav org={ctx.organizationId} isManager={ctx.isManager} isAdmin={ctx.isAdmin} active="requests"/>}
  {fromPocket&&ctx.employeeId&&<nav className={s.pocketLeaveNav} aria-label="Secciones de ausencias">
   <a href="#leave-balance-title">Mis saldos</a>
   {ctx.canEditTimeOff&&<a href="#leave-new-title">Nueva solicitud</a>}
   <a href="#leave-requests-title">Mis solicitudes</a>
  </nav>}
  {ctx.isAdmin&&!fromPocket&&<LeaveExecutive org={ctx.organizationId} timeZone={ctx.timeZone} filters={{mes,sucursal,persona,tipo,estado}}/>}
  {ctx.isAdmin&&!fromPocket&&<section className={s.quickStart} data-web-only="true" aria-label="Administración de vacaciones">
   <div><strong>Administra las reglas de tu empresa</strong><p>Define las políticas, sus condiciones y a qué empleados corresponden.</p></div>
   <Link className={s.quickStartAction} href={"/time-off/configuracion"+query}>Configurar políticas</Link>
  </section>}
  {ctx.employeeId ? (fromPocket
    ? <LeaveWorkspace organizationId={ctx.organizationId} isManager={ctx.isManager} canEdit={ctx.canEditTimeOff}/>
    : <LeaveWorkspace organizationId={ctx.organizationId} isManager={ctx.isManager} canEdit={ctx.canEditTimeOff} view="self"/>) :
   <section className={s.panel}>
    <p className={s.eyebrow}>TU CUENTA</p>
    <h2>Aún no tienes ficha de empleado</h2>
    <p className={s.muted}>Para solicitar vacaciones, un administrador debe vincularte al registro de asistencia. Como administrador puedes crear y asignar políticas desde la pestaña Configuración.</p>
   </section>}
 </main></LocalizedServer>;
}