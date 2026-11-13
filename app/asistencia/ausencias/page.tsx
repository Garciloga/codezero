import Link from "next/link";
import {notFound} from "next/navigation";
import {asistenciaContext} from "../../../lib/time-tracking/page-context";
import {LeaveWorkspace} from "./workspace";
import {LeaveModuleNav} from "./module-nav";
import s from "./leave.module.css";

export const dynamic="force-dynamic";
export default async function AusenciasPage({searchParams}:{searchParams:Promise<{empresa?:string;origen?:string}>}){
 const {empresa,origen}=await searchParams;
 const fromPocket=origen==='pocket';
 const ctx=await asistenciaContext(empresa);
 if (!ctx || !ctx.canViewTimeOff) notFound();
 // Pocket deep links must never silently fall back to another licensed tenant.
 if (fromPocket && (!empresa || ctx.organizationId!==empresa)) notFound();
 const query="?empresa="+encodeURIComponent(ctx.organizationId);
 return <main className={s.page} data-pocket-origin={fromPocket?'true':undefined}>
  <header className={s.hero}>
   <div className={s.eyebrow}>GARCILOGA / WORKFORCE / TIME OFF</div>
   <h1>Vacaciones y ausencias</h1>
   <p>Solicita días libres y consulta tus saldos. Las aprobaciones y políticas de empresa tienen su propio espacio.</p>
   <Link href={fromPocket?"/mobile":"/inicio"} className={s.back}>{fromPocket?"← Volver a Pocket":"Volver a Inicio"}</Link>
   <Link href={"/time-off/ciclos"+query} className={s.back}>Ver mis ciclos e historial</Link>
   {fromPocket&&<span className={s.pocketEntryLabel}>Tu información está protegida por los permisos de tu empresa.</span>}
  </header>
  {!fromPocket&&<LeaveModuleNav org={ctx.organizationId} isManager={ctx.isManager} isAdmin={ctx.isAdmin} active="requests"/>}
  {fromPocket&&ctx.employeeId&&<nav className={s.pocketLeaveNav} aria-label="Secciones de ausencias">
   <a href="#leave-balance-title">Mis saldos</a>
   {ctx.canEditTimeOff&&<a href="#leave-new-title">Nueva solicitud</a>}
   <a href="#leave-requests-title">Mis solicitudes</a>
  </nav>}
  {ctx.isAdmin&&!fromPocket&&<section className={s.quickStart} aria-label="Administración de vacaciones">
   <div><strong>Administra las reglas de tu empresa</strong><p>Define las políticas, sus condiciones y a qué empleados corresponden.</p></div>
   <Link className={s.quickStartAction} href={"/time-off/configuracion"+query}>Configurar políticas</Link>
  </section>}
  {ctx.employeeId ? (fromPocket
    ? <LeaveWorkspace organizationId={ctx.organizationId} key={ctx.organizationId+":"+ctx.userId+":self"} isManager={ctx.isManager} canEdit={ctx.canEditTimeOff}/>
    : <LeaveWorkspace organizationId={ctx.organizationId} key={ctx.organizationId+":"+ctx.userId+":self"} isManager={ctx.isManager} canEdit={ctx.canEditTimeOff} view="self"/>) :
   <section className={s.panel}>
    <p className={s.eyebrow}>TU CUENTA</p>
    <h2>Aún no tienes ficha de empleado</h2>
    <p className={s.muted}>Para solicitar vacaciones, un administrador debe vincularte al registro de asistencia. Como administrador puedes crear y asignar políticas desde la pestaña Configuración.</p>
   </section>}
 </main>;
}
