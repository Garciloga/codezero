import LocalizedServer from "../../components/localization/server";
import {notFound} from "next/navigation";
import Link from "next/link";
import {asistenciaContext} from "../../../lib/time-tracking/page-context";
import {createAdminSupabase} from "../../../lib/admin";
import {PresenceStation} from "./station";
import s from "../asistencia.module.css";
export const dynamic="force-dynamic";
export default async function PresenceStationPage({searchParams}:{searchParams:Promise<{empresa?:string;sucursal?:string}>}){
 const q=await searchParams;const ctx=await asistenciaContext(q.empresa);
 if(!ctx||!ctx.isAdmin||!ctx.canEditTimeTracking)notFound();
 const admin=createAdminSupabase();
 const {data:branches}=await admin.from("tt_branches")
  .select("id,name").eq("organization_id",ctx.organizationId).eq("active",true).order("name");
 const {data:policies}=await admin.from("tt_presence_settings")
  .select("branch_id").eq("organization_id",ctx.organizationId).eq("enabled",true);
 const enabled=new Set((policies??[]).map(p=>p.branch_id));
 const branch=(branches??[]).find(b=>b.id===q.sucursal&&enabled.has(b.id))??
  (branches??[]).find(b=>enabled.has(b.id));
 if(!branch)return <LocalizedServer><main className={s.page}><section className={s.panel}>
  <h1>Presence Shield</h1><p>Activa primero una sucursal y configura su geocerca desde Time Tracking.</p>
  <Link className={s.btn} href={`/asistencia/configuracion?empresa=${ctx.organizationId}#presence-shield`}>Abrir configuración</Link>
 </section></main></LocalizedServer>;
 return <LocalizedServer><main className={s.page}><PresenceStation organizationId={ctx.organizationId} branchId={branch.id} branchName={branch.name}/></main></LocalizedServer>;
}
