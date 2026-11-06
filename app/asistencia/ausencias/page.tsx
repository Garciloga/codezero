import Link from "next/link";
import { notFound } from "next/navigation";
import { asistenciaContext } from "../../../lib/time-tracking/page-context";
import { LeaveWorkspace } from "./workspace";
import { LeaveAdminPanel } from "./admin-panel";
import s from "./leave.module.css";

export const dynamic="force-dynamic";
export default async function AusenciasPage({searchParams}:{searchParams:Promise<{empresa?:string;origen?:string}>}) {
 const {empresa,origen}=await searchParams;
 const fromPocket=origen==='pocket';
 const ctx=await asistenciaContext(empresa);
 if (!ctx) notFound();
 // Pocket deep links must never silently fall back to a different licensed tenant.
 if (fromPocket && (!empresa || ctx.organizationId!==empresa)) notFound();
 return <main className={s.page} data-pocket-origin={fromPocket?'true':undefined}>
  <header className={s.hero}>
    <div className={s.eyebrow}>GARCILOGA · WORKFORCE</div>
    <h1>Time Off y ausencias</h1>
    <p>Vacaciones, permisos e incapacidades. Consulta tu saldo, proyecta fechas futuras y envía solicitudes con seguimiento.</p>
    <Link href={fromPocket?"/mobile":"/asistencia?empresa=" + ctx.organizationId} className={s.back}>{fromPocket?"← Volver a Pocket":"Volver a Mi asistencia"}</Link>
    {fromPocket&&<span className={s.pocketEntryLabel}>Tu información está protegida por los permisos de tu empresa.</span>}
  </header>
  {fromPocket&&ctx.employeeId&&<nav className={s.pocketLeaveNav} aria-label="Secciones de ausencias">
   <a href="#leave-balance-title">Mis saldos</a>
   <a href="#leave-new-title">Nueva solicitud</a>
   <a href="#leave-requests-title">Mis solicitudes</a>
  </nav>}
  {!ctx.employeeId ? <section className={s.panel}><h2>Ficha de empleado pendiente</h2><p>Tu administrador debe vincularte al registro de asistencia para solicitar ausencias.</p></section>
    : <LeaveWorkspace organizationId={ctx.organizationId} isManager={ctx.isManager}/>}
  {ctx.isAdmin && <LeaveAdminPanel organizationId={ctx.organizationId}/>}
 </main>;
}
