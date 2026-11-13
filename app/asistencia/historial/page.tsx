import Link from "next/link";
import {notFound} from "next/navigation";
import {createAdminSupabase} from "../../../lib/admin";
import {asistenciaContext,fmtMinutes,PUNCH_LABEL,EXCEPTION_LABEL,CORRECTION_REASON_LABEL,ttTime,ttDateTime} from "../../../lib/time-tracking/page-context";
import {loadAttendanceHistory} from "../../../lib/time-tracking/attendance-history-server";
import {
 isMonth,parseRange,monthStart,monthEnd,monthShift,localDay,
 SOURCE_LABEL,OT_STATUS_LABEL,CORRECTION_STATUS_LABEL,RESOLUTION_LABEL,SIGNOFF_LABEL,LEAVE_STATUS_LABEL
} from "../../../lib/time-tracking/attendance-history";
import s from "../asistencia.module.css";

export const dynamic="force-dynamic";
const titleDate=(date:string)=>new Date(date+"T12:00:00Z").toLocaleDateString("es-MX",
  {weekday:"short",day:"numeric",month:"short",year:"numeric"});
const monthTitle=(month:string)=>new Date(month+"-15T12:00:00Z").toLocaleDateString("es-MX",{month:"long",year:"numeric"});
const signed=(m:number)=>(m<0?"−":m>0?"+":"")+fmtMinutes(Math.abs(m));

export default async function HistorialAsistenciaPage({searchParams}:{
 searchParams:Promise<{empresa?:string;mes?:string;empleado?:string;desde?:string;hasta?:string}>
}){
 const {empresa,mes,empleado,desde,hasta}=await searchParams;
 const ctx=await asistenciaContext(empresa);
 if(!ctx||!ctx.canViewTimeTracking)notFound();
 const org=ctx.organizationId,timeZone=ctx.timeZone;
 // Sin ?empleado= se consulta el propio historial (comportamiento previo).
 const targetId=empleado??ctx.employeeId;
 if(!targetId)notFound();
 const viewingOther=targetId!==ctx.employeeId;
 const today=localDay(new Date().toISOString(),timeZone);
 const currentMonth=today.slice(0,7);
 const rangeRequested=desde!==undefined||hasta!==undefined;
 const range=rangeRequested?parseRange(desde,hasta):null;
 const selected=isMonth(mes)&&mes<=currentMonth?mes:currentMonth;
 const effective=range??{from:monthStart(selected),to:monthEnd(selected)};
 const actor={admin:createAdminSupabase(),userId:ctx.userId,org,role:ctx.role,employeeId:ctx.employeeId,isManager:ctx.isManager,isAdmin:ctx.isAdmin};
 const result=rangeRequested&&!range?null:await loadAttendanceHistory(actor,targetId,effective,timeZone);
 if(result?.status==="forbidden")notFound();
 const base="/asistencia/historial?empresa="+encodeURIComponent(org)+(viewingOther?"&empleado="+encodeURIComponent(targetId):"");
 const monthHref=(m:string)=>base+"&mes="+m;
 const csvHref="/api/v1/timecards/history/export?organizationId="+encodeURIComponent(org)+"&employeeId="+encodeURIComponent(targetId)+
   "&desde="+effective.from+"&hasta="+effective.to;
 const title=range?titleDate(range.from)+" – "+titleDate(range.to):monthTitle(selected);
 return <main className={s.page}>
  <section className={s.hero}>
   <p className={s.eyebrow}>GARCILOGA · CONTROL HORARIO</p>
   <h1>{viewingOther&&result?.status==="ok"?"Historial de "+result.employee.displayName:"Historial de asistencia"}</h1>
   <p className={s.lead}>Hoja de tiempo del periodo: turnos, marcas reales, horas previstas vs. trabajadas, horas extra, ausencias, anomalías y correcciones. Solo lectura. Nada se estima antes del ingreso ni después de la baja.</p>
   <div className={s.row} style={{marginTop:12}}>
     <Link className={s.btnGhost} href={viewingOther?"/asistencia/equipo?empresa="+org:"/asistencia?empresa="+org}>{viewingOther?"Volver a asistencia del equipo":"Volver a mi asistencia"}</Link>
     <Link className={s.btnGhost} href={"/time-off?empresa="+org}>Time Off</Link>
   </div>
  </section>
  <section className={s.panel} aria-label="Selector de periodo">
   <h2>{title}</h2>
   <div className={s.row}>
     {!range&&<><Link className={s.btnGhost} href={monthHref(monthShift(selected,-1))}>← Mes anterior</Link>
       {selected<currentMonth?<Link className={s.btnGhost} href={monthHref(monthShift(selected,1))}>Mes siguiente →</Link>:<span className={s.muted}>Hasta el mes actual</span>}</>}
     {range&&<Link className={s.btnGhost} href={monthHref(currentMonth)}>Volver a vista mensual</Link>}
     {result?.status==="ok"&&<a className={s.btnGhost} href={csvHref} download>Exportar CSV</a>}
   </div>
   <form method="get" action="/asistencia/historial" className={s.row} style={{marginTop:12}}>
     <input type="hidden" name="empresa" value={org}/>
     {viewingOther&&<input type="hidden" name="empleado" value={targetId}/>}
     <label>Desde <input type="date" name="desde" defaultValue={effective.from} max={today} required/></label>
     <label>Hasta <input type="date" name="hasta" defaultValue={effective.to} max={today} required/></label>
     <button className={s.btnGhost} type="submit">Ver rango</button>
     <span className={s.muted}>Máximo 62 días.</span>
   </form>
  </section>
  {result===null?<section className={s.panel}><h2>Rango no válido</h2>
    <p role="alert">Indica fechas válidas con «desde» anterior o igual a «hasta» y un máximo de 62 días.</p></section>:
   result.status==="error"?<section className={s.panel}><h2>No se pudo consultar el periodo</h2>
    <p role="alert">{result.code==="HISTORY_TOO_LARGE"?"El periodo tiene demasiados registros para mostrarse completo; acota el rango.":"Intenta de nuevo."} No se muestran ceros ni totales estimados mientras la consulta no sea confiable.</p></section>:
   <Body result={result} today={today} range={effective} org={org}/>}
 </main>;
}

function Body({result,today,range,org}:{result:Extract<Awaited<ReturnType<typeof loadAttendanceHistory>>,{status:"ok"}>;today:string;range:{from:string;to:string};org:string}){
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
  <section className={s.panel} aria-label="Firma del periodo"><h2>Firma del periodo</h2>
   {!h.signoffs.length?<p className={s.empty}>No hay firmas registradas para este rango.</p>:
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
  <p className={s.muted}><Link href={"/asistencia?empresa="+org}>Mi asistencia</Link></p>
 </>;
}
