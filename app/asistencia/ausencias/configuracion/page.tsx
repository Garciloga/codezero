import {notFound} from "next/navigation";
import {asistenciaContext} from "../../../../lib/time-tracking/page-context";
import {LeaveModuleNav} from "../module-nav";
import {LeaveGuidedManagement} from "../guided-management";
import s from "../leave.module.css";
import e from "../admin-executive.module.css";
import {LeaveAdminHero} from "../admin-executive";

export const dynamic="force-dynamic";
export default async function LeaveConfigurationPage({searchParams}:{searchParams:Promise<{empresa?:string}>}){
 const {empresa}=await searchParams,ctx=await asistenciaContext(empresa,'time_off');
 if(!ctx||!ctx.isAdmin)notFound();
 return <main className={s.page+" "+e.page+" "+s.adminExecutive}>
  <LeaveAdminHero area="policies" org={ctx.organizationId} organizationName={ctx.organizationName}/>
  <LeaveModuleNav org={ctx.organizationId} isManager={ctx.isManager} isAdmin active="policies"/>
  <LeaveGuidedManagement organizationId={ctx.organizationId} area="policies"/>
 </main>;
}
