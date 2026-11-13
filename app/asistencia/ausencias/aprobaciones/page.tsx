import {notFound} from "next/navigation";
import {asistenciaContext} from "../../../../lib/time-tracking/page-context";
import {LeaveModuleNav} from "../module-nav";
import {LeaveWorkspace} from "../workspace";
import s from "../leave.module.css";

export const dynamic="force-dynamic";
export default async function LeaveApprovalsPage({searchParams}:{searchParams:Promise<{empresa?:string}>}){
 const {empresa}=await searchParams,ctx=await asistenciaContext(empresa);
 if(!ctx||!ctx.isManager||!ctx.canViewTimeOff)notFound();
 return <main className={s.page}>
  <header className={s.hero}>
   <p className={s.eyebrow}>TIME OFF / EQUIPO</p>
   <h1>Aprobaciones y delegaciones</h1>
   <p>Revisa solicitudes de tu equipo y delega temporalmente una etapa de aprobación sin alterar el organigrama.</p>
  </header>
  <LeaveModuleNav org={ctx.organizationId} isManager={ctx.isManager} isAdmin={ctx.isAdmin} active="approvals"/>
  <LeaveWorkspace organizationId={ctx.organizationId} key={ctx.organizationId+":"+ctx.userId+":approvals"} isManager canEdit={ctx.canEditTimeOff} view="approvals"/>
 </main>;
}
