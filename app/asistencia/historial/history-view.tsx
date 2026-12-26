import {fmtMinutes,PUNCH_LABEL,EXCEPTION_LABEL,CORRECTION_REASON_LABEL,ttTime as timeIn,ttDateTime as dateTimeIn} from "../../../lib/time-tracking/page-context";
import type {History} from "../../../lib/time-tracking/attendance-history";
import {SOURCE_LABEL,OT_STATUS_LABEL,CORRECTION_STATUS_LABEL,RESOLUTION_LABEL,SIGNOFF_LABEL,LEAVE_STATUS_LABEL} from "../../../lib/time-tracking/attendance-history";
import s from "../asistencia.module.css";
import {BarChart,Donut} from "../../components/emerald/charts";
import {historyText} from "../../../lib/horizonte/attendance-history";
import {clockTimeLocale,type ClockText} from "../../../lib/horizonte/clock-panel";

const longDate=(date:string,locale:string)=>new Date(date+"T12:00:00Z").toLocaleDateString(locale,
  {weekday:"short",day:"numeric",month:"short",year:"numeric"});
const signed=(m:number)=>(m<0?"−":m>0?"+":"")+fmtMinutes(Math.abs(m));
export type HistoryViewData={
 employee:{displayName:string;employeeNumber:string;active:boolean;terminatedOn:string|null;firstStart:string|null};
 history:History;timeZone:string;
};
export function HistoryView({result,today,range,locale}:{result:HistoryViewData;today:string;range:{from:string;to:string};locale:string}){
 const t=historyText(locale),dates=clockTimeLocale(locale);
 const titleDate=(date:string)=>longDate(date,dates);
 const ttTime=(at:string,zone:string)=>timeIn(at,zone,dates);
 const ttDateTime=(at:string,zone:string)=>dateTimeIn(at,zone,"short",dates);
 /** Un estado sin nombre conocido no se muestra como código interno. */
 const label=(table:Record<string,string>,code:string)=>t(table[code]??"Sin identificar");
 /** El servidor escribe «Responsable» cuando no resuelve el nombre. */
 const person=(name:string)=>name==="Responsable"?t(name):name;
 const {employee,history:h,timeZone}=result;
 const sum=h.summary;
 const days=[...h.days].reverse();
 return <>
  <section className={s.panel} aria-label={t("Datos laborales")}>
   <p className={s.muted}>
    {employee.displayName} · {t("N.º {x}",{x:employee.employeeNumber})} · {employee.active?t("Activo"):t("Exempleado")}
    {employee.firstStart?<> · {t("Ingreso:")} <strong>{titleDate(employee.firstStart)}</strong></>:" · "+t("Sin fecha de ingreso confirmada")}
    {employee.terminatedOn?<> · {t("Baja:")} <strong>{titleDate(employee.terminatedOn)}</strong></>:null}
   </p>
   {sum.recordsOutsideEmployment>0&&<p className={s.muted} role="status">{t("{x} registro(s) caen fuera de la vigencia contractual y no se contabilizan.",{x:sum.recordsOutsideEmployment})}</p>}
  </section>
  <div className={s.grid2}>
   <section className={s.panel} aria-label={t("Resumen del periodo")}><h2>{t("Resumen")}</h2>
    <ul className={s.list}>
     <li><span>{t("Horas trabajadas")}</span><strong>{fmtMinutes(sum.workedMinutes)}</strong></li>
     <li><span>{t("Horas previstas (turnos programados)")}</span><strong>{fmtMinutes(sum.expectedMinutes)}</strong></li>
     <li><span>{t("Saldo (días cerrados)")}</span><strong>{signed(sum.balanceMinutes)}</strong></li>
     <li><span>{t("Horas extra calculadas")}</span><strong>{fmtMinutes(sum.overtimeMinutes)}</strong></li>
     <li><span>{t("Ausencias aprobadas (días)")}</span><strong>{sum.leaveDays}</strong></li>
    </ul></section>
   <section className={s.panel} aria-label={t("Pendientes e incidencias")}><h2>{t("Incidencias")}</h2>
    <ul className={s.list}>
     <li><span>{t("Retardos")}</span><strong>{sum.lateCount}</strong></li>
     <li><span>{t("Anomalías pendientes / resueltas")}</span><strong>{sum.anomaliesPending} / {sum.anomaliesResolved}</strong></li>
     <li><span>{t("Horas extra solicitadas: pendientes")}</span><strong>{fmtMinutes(sum.overtimePending)}</strong></li>
     <li><span>{t("Aprobadas / rechazadas")}</span><strong>{fmtMinutes(sum.overtimeApproved)} / {fmtMinutes(sum.overtimeRejected)}</strong></li>
     <li><span>{t("Correcciones: pendientes / aprobadas / rechazadas")}</span><strong>{sum.correctionsPending} / {sum.correctionsApproved} / {sum.correctionsRejected}</strong></li>
    </ul></section>
  </div>
  <HistoryCharts days={h.days} worked={sum.workedMinutes} expected={sum.expectedMinutes} t={t} dates={dates}/>
  <section className={s.panel} aria-label={t("Firma del periodo")}><h2>{t("Firma del periodo")}</h2>
   {!h.signoffs.length?<p className={s.empty}>{t("No hay periodos de nómina que apliquen a este rango.")}</p>:
    <ul className={s.list}>{h.signoffs.map(f=><li key={f.periodId}><span>{titleDate(f.startsOn)} – {titleDate(f.endsOn)}</span>
     <span className={s.badge}>{label(SIGNOFF_LABEL,f.status)}{f.employeeSignedAt?" · "+t("firmó {x}",{x:ttDateTime(f.employeeSignedAt,timeZone)}):""}{f.supervisorApprovedAt?" · "+t("aprobó {x}",{x:ttDateTime(f.supervisorApprovedAt,timeZone)}):""}</span></li>)}</ul>}
  </section>
  <section className={s.panel} aria-label={t("Detalle diario")}><h2>{t("Detalle diario")}</h2>
   {!days.length?<p className={s.empty}>{t("No hay turnos ni jornadas registradas en el periodo.")}</p>:
   <div className={s.tableWrap}><table className={s.table}>
    <thead><tr><th>{t("Día")}</th><th>{t("Turno")}</th><th>{t("Marcas")}</th><th>{t("Trabajado / Previsto")}</th><th>{t("Horas extra")}</th><th>{t("Incidencias")}</th><th>{t("Correcciones")}</th></tr></thead>
    <tbody>{days.map(d=><tr key={d.date}>
     <td>{titleDate(d.date)}{d.date===today&&<span className={s.muted}> · {t("hoy")}</span>}</td>
     <td>{d.shifts.length?d.shifts.map((x,i)=><div key={i}>{ttTime(x.startUtc,timeZone)}–{ttTime(x.endUtc,timeZone)}</div>):<span className={s.muted}>{t("Sin turno")}</span>}
      {d.leave&&<div><span className={s.badge}>{t(d.leave.label)} · {label(LEAVE_STATUS_LABEL,d.leave.status)}</span></div>}</td>
     <td>{d.punches.length?d.punches.map(p=><div key={p.id}>{ttTime(p.atUtc,timeZone)} {label(PUNCH_LABEL,p.type)}<span className={s.muted}> · {label(SOURCE_LABEL,p.source)}</span></div>):<span className={s.muted}>{t("Sin marcas")}</span>}</td>
     <td>{fmtMinutes(d.workedMinutes)} / {fmtMinutes(d.expectedMinutes)}
      {d.timecardStatus&&<div className={s.muted}>{d.timecardStatus==="NEEDS_REVIEW"?t("En revisión"):d.timecardStatus==="APPROVED"?t("Aprobada")+(d.timecardApprovedAt?" · "+ttDateTime(d.timecardApprovedAt,timeZone):""):t("Calculada")}</div>}</td>
     <td>{d.overtime.length?d.overtime.map(o=><div key={o.id}>{o.requestedMinutes} min · <span className={s.badge}>{label(OT_STATUS_LABEL,o.status)}</span>{o.decidedByName?<span className={s.muted}> · {person(o.decidedByName)}{o.decidedAt?", "+ttDateTime(o.decidedAt,timeZone):""}</span>:null}</div>):
      d.overtimeMinutes>0?<span>{t("{x} calculadas",{x:fmtMinutes(d.overtimeMinutes)})}</span>:<span className={s.muted}>—</span>}</td>
     <td>{d.exceptions.length?d.exceptions.map(e=><div key={e.id}>{label(EXCEPTION_LABEL,e.type)} <span className={s.badge}>{label(RESOLUTION_LABEL,e.resolution)}</span>
      {e.resolvedByName&&<span className={s.muted}> · {person(e.resolvedByName)}{e.resolvedAt?", "+ttDateTime(e.resolvedAt,timeZone):""}</span>}</div>):<span className={s.muted}>—</span>}</td>
     <td>{d.corrections.length?d.corrections.map(c=><div key={c.id}>{label(PUNCH_LABEL,c.punchType)} {ttTime(c.requestedAtUtc,timeZone)} · {label(CORRECTION_REASON_LABEL,c.reason)}<br/>
      <span className={s.badge}>{label(CORRECTION_STATUS_LABEL,c.status)}</span>
      <span className={s.muted}> {t("solicitó {x}",{x:person(c.requestedByName)})}{c.reviewedByName?" · "+t("revisó {x}",{x:person(c.reviewedByName)})+(c.reviewedAt?", "+ttDateTime(c.reviewedAt,timeZone):""):""}</span></div>):<span className={s.muted}>—</span>}</td>
    </tr>)}</tbody>
   </table></div>}
   <p className={s.muted}>{t("Los fichajes originales se conservan; las correcciones se solicitan mediante el flujo autorizado. Periodo: {x} a {y}.",{x:titleDate(range.from),y:titleDate(range.to)})}</p>
  </section>
 </>;
}

/** Emerald Premium 2.0 · real worked hours only. Days without shifts or work are
 * not drawn as zero; compliance is shown only when scheduled minutes exist. */
function HistoryCharts({days,worked,expected,t,dates}:{days:History["days"];worked:number;expected:number;t:ClockText;dates:string}){
 const recent=days.filter(d=>d.workedMinutes>0||d.expectedMinutes>0).slice(-14);
 if(!recent.length)return null;
 const label=(date:string)=>new Date(date+"T12:00:00Z").toLocaleDateString(dates,{day:"numeric",month:"short"});
 const pct=expected>0?Math.round(Math.min(worked/expected,9.99)*1000)/10:null;
 return <section className={s.panel} aria-label={t("Gráficas del periodo")}>
  <h2>{t("Horas trabajadas por día")}</h2>
  <div className="ep2-donut-row" style={{alignItems:"flex-end"}}>
   {pct!==null&&<Donut label={t("Horas trabajadas frente a previstas")} value={pct+"%"} caption={t("de lo previsto")} size={140}
    segments={[{label:t("Trabajadas"),value:Math.min(worked,expected)},{label:t("Restantes"),value:Math.max(0,expected-worked),tone:"muted"}]}/>}
   <div style={{flex:"1 1 320px",minWidth:0}}>
    <BarChart label={t("Horas trabajadas por día")} unit=" h"
     points={recent.map(d=>({label:label(d.date),value:d.workedMinutes>0?Math.round(d.workedMinutes/6)/10:null}))}/>
   </div>
  </div>
  <p className={s.muted}>{t("Últimos {x} días con turno o jornada registrada. Los días sin marcas se muestran como «—».",{x:recent.length})}</p>
 </section>;
}
