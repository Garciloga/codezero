import {notFound} from "next/navigation";
import {asistenciaContext} from "../../../../lib/time-tracking/page-context";
import {LeaveModuleNav} from "../module-nav";
import {LeaveAdminPanel} from "../admin-panel";
import s from "../leave.module.css";
import e from "../admin-executive.module.css";
import {LeaveAdminHero,LeaveAdminShortcuts} from "../admin-executive";

export const dynamic="force-dynamic";
export default async function LeaveOperationsPage({searchParams}:{searchParams:Promise<{empresa?:string}>}){
 const {empresa}=await searchParams,ctx=await asistenciaContext(empresa,'time_off');
 if(!ctx||!ctx.isAdmin)notFound();
 return <main className={s.page+" "+e.page+" "+s.adminExecutive}>
  <LeaveAdminHero area="operations" org={ctx.organizationId} organizationName={ctx.organizationName}/>
  <LeaveModuleNav org={ctx.organizationId} isManager={ctx.isManager} isAdmin active="operations"/>
  <LeaveAdminShortcuts area="operations" org={ctx.organizationId} canEdit={ctx.canEditTimeOff}/>
  <LeaveAdminPanel organizationId={ctx.organizationId} mode="operations"/>
 </main>;
}
