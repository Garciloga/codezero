import {notFound} from "next/navigation";
import {asistenciaContext} from "../../../../lib/time-tracking/page-context";
import {LeaveModuleNav} from "../module-nav";
import {LeaveAdminPanel} from "../admin-panel";
import s from "../leave.module.css";

export const dynamic="force-dynamic";
export default async function LeaveOperationsPage({searchParams}:{searchParams:Promise<{empresa?:string}>}){
 const {empresa}=await searchParams,ctx=await asistenciaContext(empresa,'time_off');
 if(!ctx||!ctx.isAdmin)notFound();
 return <main className={s.page}>
  <header className={s.hero}>
   <p className={s.eyebrow}>TIME OFF / RECURSOS HUMANOS</p>
   <h1>Operación y auditoría</h1>
   <p>Conciliaciones de turnos, calendarios festivos y cambios que requieren revisión de Recursos Humanos.</p>
  </header>
  <LeaveModuleNav org={ctx.organizationId} isManager={ctx.isManager} isAdmin active="operations"/>
  <LeaveAdminPanel organizationId={ctx.organizationId} mode="operations"/>
 </main>;
}
