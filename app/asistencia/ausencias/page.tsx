import Link from "next/link";
import {notFound} from "next/navigation";
import {asistenciaContext} from "../../../lib/time-tracking/page-context";
import {LeaveWorkspace} from "./workspace";
import {LeaveModuleNav} from "./module-nav";
import s from "./leave.module.css";
export const dynamic="force-dynamic";
export default async function AusenciasPage({searchParams}:{searchParams:Promise<{empresa?:string}>}){
 const {empresa}=await searchParams;
 const ctx=await asistenciaContext(empresa);
 if(!ctx)notFound();
 const query="?empresa="+encodeURIComponent(ctx.organizationId);
 return <main className={s.page}>
  <header className={s.hero}>
   <div className={s.eyebrow}>GARCILOGA / WORKFORCE / TIME OFF</div>
   <h1>Vacaciones y ausencias</h1>
   <p>Una vista para tus saldos, solicitudes y días de descanso. Las aprobaciones y las políticas de empresa tienen su propio espacio.</p>
   <Link href={"/asistencia"+query} className={s.back}>Volver a Mi asistencia</Link>
  </header>
  <LeaveModuleNav org={ctx.organizationId} isManager={ctx.isManager} isAdmin={ctx.isAdmin} active="requests"/>
  {ctx.isAdmin&&<section className={s.quickStart} aria-label="Administración de vacaciones">
   <div><strong>Administra las reglas de tu empresa</strong><p>Define las políticas, sus condiciones y a qué empleados corresponden.</p></div>
   <Link className={s.quickStartAction} href={"/asistencia/ausencias/configuracion"+query}>Configurar políticas</Link>
  </section>}
  {ctx.employeeId?<LeaveWorkspace organizationId={ctx.organizationId} isManager={ctx.isManager} view="self"/>:
   <section className={s.panel}>
    <p className={s.eyebrow}>TU CUENTA</p>
    <h2>Aún no tienes ficha de empleado</h2>
    <p className={s.muted}>Para solicitar vacaciones, un administrador debe vincularte al registro de asistencia. Como administrador puedes crear y asignar políticas desde la pestaña Configuración.</p>
   </section>}
 </main>;
}