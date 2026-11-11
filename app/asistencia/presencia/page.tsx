import {notFound} from "next/navigation";
import Link from "next/link";
import {asistenciaContext} from "../../../lib/time-tracking/page-context";
import {OfficePresenceDisplay} from "./office-display";
import s from "../asistencia.module.css";
export const dynamic="force-dynamic";
export default async function PresenceOfficePage({searchParams}:{searchParams:Promise<{empresa?:string;sucursal?:string}>}){
 const {empresa,sucursal}=await searchParams;
 const ctx=await asistenciaContext(empresa);
 if(!ctx||!ctx.isAdmin||!ctx.canEditTimeTracking)notFound();
 const {data:offices}=await ctx.supabase.from("tt_branches")
  .select("id,name").eq("organization_id",ctx.organizationId).eq("active",true).order("name");
 return <main className={s.page}>
  <section className={s.hero}>
   <p className={s.eyebrow}>Time Tracking · Garciloga Presence Shield</p>
   <h1>Pantalla de recepción</h1>
   <p className={s.lead}>Código de acceso temporal, renovado automáticamente. Solo las cuentas administradoras pueden mostrarlo.</p>
   <Link className={s.btnGhost} href={`/asistencia/configuracion?empresa=${ctx.organizationId}#presence`}>Configurar oficinas</Link>
  </section>
  {offices?.length?<OfficePresenceDisplay organizationId={ctx.organizationId} offices={offices} initialBranch={sucursal??""}/>:
   <section className={s.panel}><p className={s.muted}>Agrega una sucursal y su geocerca antes de activar Presence Shield.</p></section>}
 </main>;
}
