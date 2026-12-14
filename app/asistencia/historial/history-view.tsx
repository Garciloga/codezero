import {fmtMinutes,PUNCH_LABEL,EXCEPTION_LABEL,CORRECTION_REASON_LABEL,ttTime,ttDateTime} from "../../../lib/time-tracking/page-context";
import type {History} from "../../../lib/time-tracking/attendance-history";
import {SOURCE_LABEL,OT_STATUS_LABEL,CORRECTION_STATUS_LABEL,RESOLUTION_LABEL,SIGNOFF_LABEL,LEAVE_STATUS_LABEL} from "../../../lib/time-tracking/attendance-history";
import s from "../asistencia.module.css";
import {BarChart,Donut} from "../../components/emerald/charts";

const titleDate=(date:string)=>new Date(date+"T12:00:00Z").toLocaleDateString("es-MX",
  {weekday:"short",day:"numeric",month:"short",year:"numeric"});
const signed=(m:number)=>(m<0?"−":m>0?"+":"")+fmtMinutes(Math.abs(m));
export type HistoryViewData={
 employee:{displayName:string;employeeNumber:string;active:boolean;terminatedOn:string|null;firstStart:string|null};
 history:History;timeZone:string;
};
export function HistoryView({result,today,range}:{result:HistoryViewData;today:string;range:{from:string;to:string}}){
 const {employee,history:h,timeZone}=result;
 const sum=h.summary;
 const days=[...h.days].reverse();
 return <>
  <section className={s.panel} aria-label="Datos laborales">
   <p className={s.muted}>
    {employee.displayName} · N.º {employee.employeeNumber} · {employee.active?"Activo":"Exempleado"}
    {employee.firstStart?<> · Ingreso: <strong>{titleDate(employee.firstStart)}</strong></>:" · Sin fecha de ingreso confirmada"}
    {employee.terminatedOn?<> · Baja: <strong>{titleDate(employee.terminatedOn)}</strong></>:null}
   </p>
   {sum.recordsOutsideEmployment>0&&<p className={s.muted} role="status">{sum.recordsOutsideEmployment} registro(s) caen fuera de la vigencia contractual y no se contabilizan.</p>}
  </section>
  <div className={s.grid2}>
   <section className={s.panel} aria-label="Resumen del periodo"><h2>Resumen</h2>
    <ul className={s.list}>
     <li><span>Horas trabajadas</span><strong>{fmtMinutes(sum.workedMinutes)}</strong></li>
     <li><span>Horas previstas (turnos programados)</span><strong>{fmtMinutes(sum.expectedMinutes)}</strong></li>
     <li><span>Saldo (días cerrados)</span><strong>{signed(sum.balanceMinutes)}</strong></li>
     <li><span>Horas extra calculadas</span><strong>{fmtMinutes(sum.overtimeMinutes)}</strong></li>
     <li><span>Ausencias aprobadas (días)</span><strong>{sum.leaveDays}</strong></li>
    </ul></section>
   <section className={s.panel} aria-label="Pendientes e incidencias"><h2>Incidencias</h2>
    <ul className={s.list}>
     <li><span>Retardos</span><strong>{sum.lateCount}</strong></li>
     <li><span>Anomalías pendientes / resueltas</span><strong>{sum.anomaliesPending} / {sum.anomaliesResolved}</strong></li>
     <li><span>Horas extra solicitadas: pendientes</span><strong>{fmtMinutes(sum.overtimePending)}</strong></li>
     <li><span>Aprobadas / rechazadas</span><strong>{fmtMinutes(sum.overtimeApproved)} / {fmtMinutes(sum.overtimeRejected)}</strong></li>
     <li><span>Correcciones: pendientes / aprobadas / rechazadas</span><strong>{sum.correctionsPending} / {sum.correctionsApproved} / {sum.correctionsRejected}</strong></li>
    </ul></section>
  </div>
  <HistoryCharts days={h.days} worked={sum.workedMinutes} expected={sum.expectedMinutes}/>
  <section className={s.panel} aria-label="Firma del periodo"><h2>Firma del periodo</h2>
   {!h.signoffs.length?<p className={s.empty}>No hay periodos de nómina que apliquen a este rango.</p>:
    <ul className={s.list}>{h.signoffs.map(f=><li key={f.periodId}><span>{titleDate(f.startsOn)} – {titleDate(f.endsOn)}</span>
     <span className={s.badge}>{SIGNOFF_LABEL[f.status]??f.status}{f.employeeSignedAt?" · firmó "+ttDateTime(f.employeeSignedAt,timeZone):""}{f.supervisorApprovedAt?" · aprobó "+ttDateTime(f.supervisorApprovedAt,timeZone):""}</span></li>)}</ul>}
  </section>
  <section className={s.panel} aria-label="Detalle diario"><h2>Detalle diario</h2>
   {!days.length?<p className={s.empty}>No hay turnos ni jornadas registradas en el periodo.</p>:
   <div className={s.tableWrap}><table className={s.table}>
    <thead><tr><th>Día</th><th>Turno</th><th>Marcas</th><th>Trabajado / Previsto</th><th>Horas extra</th><th>Incidencias</th><th>Correcciones</th></tr></thead>
    <tbody>{days.map(d=><tr key={d.date}>
     <td>{titleDate(d.date)}{d.date===today&&<span className={s.muted}> · hoy</span>}</td>
     <td>{d.shifts.length?d.shifts.map((x,i)=><div key={i}>{ttTime(x.startUtc,timeZone)}–{ttTime(x.endUtc,timeZone)}</div>):<span className={s.muted}>Sin turno</span>}
      {d.leave&&<div><span className={s.badge}>{d.leave.label} · {LEAVE_STATUS_LABEL[d.leave.status]??d.leave.status}</span></div>}</td>
     <td>{d.punches.length?d.punches.map(p=><div key={p.id}>{ttTime(p.atUtc,timeZone)} {PUNCH_LABEL[p.type]??p.type}<span className={s.muted}> · {SOURCE_LABEL[p.source]??p.source}</span></div>):<span className={s.muted}>Sin marcas</span>}</td>
     <td>{fmtMinutes(d.workedMinutes)} / {fmtMinutes(d.expectedMinutes)}
      {d.timecardStatus&&<div className={s.muted}>{d.timecardStatus==="NEEDS_REVIEW"?"En revisión":d.timecardStatus==="APPROVED"?"Aprobada"+(d.timecardApprovedAt?" · "+ttDateTime(d.timecardApprovedAt,timeZone):""):"Calculada"}</div>}</td>
     <td>{d.overtime.length?d.overtime.map(o=><div key={o.id}>{o.requestedMinutes} min · <span className={s.badge}>{OT_STATUS_LABEL[o.status]??o.status}</span>{o.decidedByName?<span className={s.muted}> · {o.decidedByName}{o.decidedAt?", "+ttDateTime(o.decidedAt,timeZone):""}</span>:null}</div>):
      d.overtimeMinutes>0?<span>{fmtMinutes(d.overtimeMinutes)} calculadas</span>:<span className={s.muted}>—</span>}</td>
     <td>{d.exceptions.length?d.exceptions.map(e=><div key={e.id}>{EXCEPTION_LABEL[e.type]??e.type} <span className={s.badge}>{RESOLUTION_LABEL[e.resolution]??e.resolution}</span>
      {e.resolvedByName&&<span className={s.muted}> · {e.resolvedByName}{e.resolvedAt?", "+ttDateTime(e.resolvedAt,timeZone):""}</span>}</div>):<span className={s.muted}>—</span>}</td>
     <td>{d.corrections.length?d.corrections.map(c=><div key={c.id}>{PUNCH_LABEL[c.punchType]??c.punchType} {ttTime(c.requestedAtUtc,timeZone)} · {CORRECTION_REASON_LABEL[c.reason]??c.reason}<br/>
      <span className={s.badge}>{CORRECTION_STATUS_LABEL[c.status]??c.status}</span>
      <span className={s.muted}> solicitó {c.requestedByName}{c.reviewedByName?" · revisó "+c.reviewedByName+(c.reviewedAt?", "+ttDateTime(c.reviewedAt,timeZone):""):""}</span></div>):<span className={s.muted}>—</span>}</td>
    </tr>)}</tbody>
   </table></div>}
   <p className={s.muted}>Los fichajes originales se conservan; las correcciones se solicitan mediante el flujo autorizado. Periodo: {range.from} a {range.to}.</p>
  </section>
 </>;
}

/** Emerald Premium 2.0 · real worked hours only. Days without shifts or work are
 * not drawn as zero; compliance is shown only when scheduled minutes exist. */
function HistoryCharts({days,worked,expected}:{days:History["days"];worked:number;expected:number}){
 const recent=days.filter(d=>d.workedMinutes>0||d.expectedMinutes>0).slice(-14);
 if(!recent.length)return null;
 const label=(date:string)=>new Date(date+"T12:00:00Z").toLocaleDateString("es-MX",{day:"numeric",month:"short"});
 const pct=expected>0?Math.round(Math.min(worked/expected,9.99)*1000)/10:null;
 return <section className={s.panel} aria-label="Gráficas del periodo">
  <h2>Horas trabajadas por día</h2>
  <div className="ep2-donut-row" style={{alignItems:"flex-end"}}>
   {pct!==null&&<Donut label="Horas trabajadas frente a previstas" value={pct+"%"} caption="de lo previsto" size={140}
    segments={[{label:"Trabajadas",value:Math.min(worked,expected)},{label:"Restantes",value:Math.max(0,expected-worked),tone:"muted"}]}/>}
   <div style={{flex:"1 1 320px",minWidth:0}}>
    <BarChart label="Horas trabajadas por día" unit=" h"
     points={recent.map(d=>({label:label(d.date),value:d.workedMinutes>0?Math.round(d.workedMinutes/6)/10:null}))}/>
   </div>
  </div>
  <p className={s.muted}>Últimos {recent.length} días con turno o jornada registrada. Los días sin marcas se muestran como «—».</p>
 </section>;
}
