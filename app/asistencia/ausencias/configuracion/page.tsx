import {notFound} from "next/navigation";
import Link from "next/link";
import {asistenciaContext} from "../../../../lib/time-tracking/page-context";
import {LeaveModuleNav} from "../module-nav";
import {LeavePolicyConfigurator} from "../policy-configurator";
import {LeaveAdminPanel} from "../admin-panel";
import s from "../leave.module.css";

export const dynamic="force-dynamic";
export default async function LeaveConfigurationPage({searchParams}:{searchParams:Promise<{empresa?:string}>}){
 const {empresa}=await searchParams,ctx=await asistenciaContext(empresa,'time_off');
 if(!ctx||!ctx.isAdmin)notFound();
 return <main className={s.page}>
  <header className={s.hero}>
   <p className={s.eyebrow}>TIME OFF / CONFIGURACIÓN</p>
   <h1>Políticas de vacaciones y ausencias</h1>
   <p>Define las reglas que aplican a tu empresa y asígnalas a sus empleados. Los saldos reales se registran en el libro mayor.</p>
  </header>
  <LeaveModuleNav org={ctx.organizationId} isManager={ctx.isManager} isAdmin active="policies"/>
  <p><Link href={`/asistencia/configuracion?empresa=${ctx.organizationId}#aprobaciones`}>Configurar aprobadores secuenciales de vacaciones (1 a 3 niveles)</Link></p>
  <LeavePolicyConfigurator organizationId={ctx.organizationId}/>
  <LeaveAdminPanel organizationId={ctx.organizationId} mode="policies"/>
 </main>;
}
