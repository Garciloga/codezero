import Link from "next/link";
import { notFound } from "next/navigation";
import { asistenciaContext } from "../../../lib/time-tracking/page-context";
import { LeaveWorkspace } from "./workspace";
import { LeaveAdminPanel } from "./admin-panel";
import s from "./leave.module.css";

export const dynamic="force-dynamic";
export default async function AusenciasPage({searchParams}:{searchParams:Promise<{empresa?:string}>}) {
 const {empresa}=await searchParams;
 const ctx=await asistenciaContext(empresa);
 if (!ctx) notFound();
 return <main className={s.page}>
  <header className={s.hero}>
    <div className={s.eyebrow}>GARCILOGA · WORKFORCE</div>
    <h1>Time Off y ausencias</h1>
    <p>Vacaciones, permisos e incapacidades. Consulta tu saldo, proyecta fechas futuras y envía solicitudes con seguimiento.</p>
    <Link href={"/asistencia?empresa=" + ctx.organizationId} className={s.back}>Volver a Mi asistencia</Link>
  </header>
  {!ctx.employeeId ? <section className={s.panel}><h2>Ficha de empleado pendiente</h2><p>Tu administrador debe vincularte al registro de asistencia para solicitar ausencias.</p></section>
    : <LeaveWorkspace organizationId={ctx.organizationId} isManager={ctx.isManager}/>}
  {ctx.isAdmin && <LeaveAdminPanel organizationId={ctx.organizationId}/>}
 </main>;
}
