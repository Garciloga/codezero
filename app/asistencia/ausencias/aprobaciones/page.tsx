import {notFound} from "next/navigation";
import {asistenciaContext} from "../../../../lib/time-tracking/page-context";
import {LeaveModuleNav} from "../module-nav";
import {LeaveWorkspace} from "../workspace";
import s from "../leave.module.css";
import e from "../admin-executive.module.css";
import {LeaveAdminHero,LeaveAdminShortcuts} from "../admin-executive";

export const dynamic="force-dynamic";
export default async function LeaveApprovalsPage({searchParams}:{searchParams:Promise<{empresa?:string}>}){
 const {empresa}=await searchParams,ctx=await asistenciaContext(empresa,'time_off');
 if(!ctx||!ctx.isManager||!ctx.canViewTimeOff)notFound();
 return <main className={s.page+" "+e.page+" "+s.adminExecutive} data-hz-clean="secciones">
  <LeaveAdminHero area="approvals" org={ctx.organizationId} organizationName={ctx.organizationName}/>
  <LeaveModuleNav org={ctx.organizationId} isManager={ctx.isManager} isAdmin={ctx.isAdmin} active="approvals"/>
  <LeaveAdminShortcuts area="approvals" org={ctx.organizationId} canEdit={ctx.canEditTimeOff}/>
  <LeaveWorkspace organizationId={ctx.organizationId} isManager canEdit={ctx.canEditTimeOff} view="approvals"/>
 </main>;
}
