import LocalizedServer from "../../components/localization/server";
import {localeContext} from "../../../lib/localization/server";
import {LANGUAGE_TAGS} from "../../../lib/localization/shared";
import Link from "next/link";
import {notFound} from "next/navigation";
import {createAdminSupabase} from "../../../lib/admin";
import {dateInZone} from "../../../lib/leave/engine";
import {loadLeaveCycleSummary} from "../../../lib/leave/cycles-server";
import {asistenciaContext} from "../../../lib/time-tracking/page-context";
import s from "../../asistencia/ausencias/leave.module.css";

export const dynamic="force-dynamic";
const validMonth=(value:unknown):value is string=>
 typeof value==="string"&&/^\d{4}-(0[1-9]|1[0-2])$/.test(value);
const shift=(month:string,amount:number)=>{
 const [y,m]=month.split("-").map(Number);
 return new Date(Date.UTC(y,m-1+amount,1)).toISOString().slice(0,7);
};
const labelDate=(date:string,tag="es-MX")=>new Date(date+"T12:00:00Z")
 .toLocaleDateString(tag,{day:"numeric",month:"short",year:"numeric"});
const monthLabel=(date:string,tag="es-MX")=>new Date(date+"-15T12:00:00Z")
 .toLocaleDateString(tag,{month:"long",year:"numeric"});
const fmt=(value:number,tag="es-MX")=>new Intl.NumberFormat(tag,{maximumFractionDigits:4}).format(value);
export default async function CiclosVacacionesPage({searchParams}:{
 searchParams:Promise<{empresa?:string;mes?:string}>
}){
  const {locale}=await localeContext();
 const {empresa,mes}=await searchParams;
 const ctx=await asistenciaContext(empresa,'time_off');
 if(!ctx||!ctx.employeeId||!ctx.canViewTimeOff||(empresa&&ctx.organizationId!==empresa))notFound();
 const admin=createAdminSupabase();
 const {data:employee}=await admin.from("tt_employees").select("timezone")
  .eq("organization_id",ctx.organizationId).eq("id",ctx.employeeId).eq("user_id",ctx.userId).maybeSingle();
 if(!employee)notFound();
 const today=dateInZone(new Date().toISOString(),employee.timezone||ctx.timeZone);
 const currentMonth=today.slice(0,7);
 const month=validMonth(mes)&&mes<=currentMonth?mes:currentMonth;
 const summary=await loadLeaveCycleSummary({
  admin,org:ctx.organizationId,employeeId:ctx.employeeId,month,today
 }).catch(()=>null);
 const firstMonth=summary?.hireDate?.slice(0,7)??null;
 const previous=shift(month,-1),next=shift(month,1);
 const canPrev=firstMonth!==null&&previous>=firstMonth;
 const canNext=next<=currentMonth;
 const url=(m:string)=>"/time-off/ciclos?empresa="+encodeURIComponent(ctx.organizationId)+"&mes="+m;
 return <LocalizedServer><main className={s.page} data-hz-clean="secciones">
  <header className={s.hero} data-hz-head>
   <span className={s.eyebrow}>GARCILOGA / WORKFORCE / TIME OFF</span>
   <h1>Historial de ciclos de vacaciones</h1>
   <p>Revisa meses anteriores desde tu ingreso. Los acumulados proceden del libro de movimientos; las simulaciones de prorrateo no son saldos concedidos.</p>
   <Link className={s.back} href={"/time-off?empresa="+encodeURIComponent(ctx.organizationId)}>← Volver a Time Off</Link>
  </header>
  <section className={s.panel}>
   <h2 translate="no">{monthLabel(month,LANGUAGE_TAGS[locale])}</h2>
   <nav aria-label="Meses de vacaciones" style={{display:"flex",gap:12,flexWrap:"wrap",marginTop:12}}>
    {canPrev?<Link className={s.back} href={url(previous)}>← Mes anterior</Link>:<span className={s.muted}>Primer mes disponible</span>}
    {canNext?<Link className={s.back} href={url(next)}>Mes siguiente →</Link>:<span className={s.muted}>Hasta el mes actual</span>}
   </nav>
   {summary?.hireDate&&<p className={s.muted}>Ingreso confirmado: {labelDate(summary.hireDate,LANGUAGE_TAGS[locale])}</p>}
  </section>
  {!summary?<section className={s.panel}><h2>No fue posible consultar el historial</h2>
   <p>Intenta de nuevo. No se muestran estimaciones como si fueran saldos reales.</p>
  </section>:summary.unavailableReason?<section className={s.panel}>
   <h2>{({
     HIRE_DATE_REQUIRED:"Falta la fecha de ingreso",BEFORE_HIRE:"Periodo anterior al ingreso",
     OUTSIDE_CONTRACT:"Fuera de la vigencia laboral",NO_POLICIES:"Sin políticas asignadas",
     NO_POLICY_IN_PERIOD:"Sin política para este periodo",NO_CYCLE:"Ciclo no disponible"
    } as Record<string,string>)[summary.unavailableReason]??"Sin información disponible"}</h2>
   <p>Los periodos sin contrato o sin asignación efectiva no generan devengos ni saldos ficticios.</p>
  </section>:<><section className={s.panel}>
   <span className={s.eyebrow}>POLÍTICA APLICABLE</span>
   <h2 translate="no">{summary.policyName}</h2>
   {summary.cycle&&<p>
    Ciclo: {labelDate(summary.cycle.start,LANGUAGE_TAGS[locale])} al {labelDate(summary.cycle.end,LANGUAGE_TAGS[locale])}.
    <br/>Tramo efectivo: {labelDate(summary.cycle.visibleFrom,LANGUAGE_TAGS[locale])} al {labelDate(summary.cycle.visibleTo,LANGUAGE_TAGS[locale])}.
   </p>}
  </section>
  <section className={s.panel}>
   <h2>Movimientos registrados en el ciclo</h2>
   <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(165px,1fr))",gap:12}}>
    {([
     ["Acumulado",summary.ledger.accrued],["Días / unidades tomados",summary.ledger.taken],
     ["Transferidos",summary.ledger.carryover],["Ajustes",summary.ledger.adjustments],
     ["Pendientes reservados",summary.ledger.pending],["Saldo según movimientos",summary.ledger.available]
    ] as [string,number][]).map(([label,value])=>
     <article key={label} style={{padding:16,border:"1px solid var(--border,var(--vivo-border,#d0ded7))",borderRadius:14,
       background:"var(--surface,var(--vivo-surface,transparent))",minWidth:0}}>
      <p className={s.muted}>{label}</p><strong style={{fontSize:"1.4rem",fontVariantNumeric:"tabular-nums"}}>{fmt(value,LANGUAGE_TAGS[locale])}</strong>
     </article>)}
   </div>
   <p className={s.muted}>El saldo histórico se calcula desde entradas auditadas y vencimientos de bolsas; no se modifica al consultar el ciclo. Los registros con restricciones de auditoría permanecen en la empresa.</p>
   {summary.projection&&<p className={s.muted}>Prorrateo orientativo hasta la fecha de corte: {fmt(summary.projection.units,LANGUAGE_TAGS[locale])} {summary.projection.unit==="DAYS"?"días":"horas"}. Es una simulación, no un saldo otorgado.</p>}
  </section></>}
  {!!summary?.policyTimeline.length&&<section className={s.panel}>
   <h2>Línea temporal de políticas</h2>
   <ul>{summary.policyTimeline.map((a,i)=><li key={a.policyId+"-"+a.start+"-"+i} style={{paddingBlock:8}}>
    <strong translate="no">{a.name}</strong> · {labelDate(a.start,LANGUAGE_TAGS[locale])} — {a.end?labelDate(a.end,LANGUAGE_TAGS[locale]):"Vigente"}
   </li>)}</ul>
  </section>}
 </main></LocalizedServer>;
}
