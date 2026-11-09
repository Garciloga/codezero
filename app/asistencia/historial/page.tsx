import Link from "next/link";
import {notFound} from "next/navigation";
import {createAdminSupabase} from "../../../lib/admin";
import {readEmploymentGuard} from "../../../lib/hr/employment-window-server";
import {asistenciaContext,fmtMinutes} from "../../../lib/time-tracking/page-context";
import s from "../asistencia.module.css";

export const dynamic="force-dynamic";
const validMonth=(m:unknown):m is string=>
  typeof m==="string"&&/^\d{4}-(0[1-9]|1[0-2])$/.test(m);
function monthShift(month:string,increment:number):string{
 const [year,n]=month.split("-").map(Number);
 return new Date(Date.UTC(year,n-1+increment,1)).toISOString().slice(0,7);
}
function monthEnd(month:string):string{
 return new Date(Date.UTC(Number(month.slice(0,4)),Number(month.slice(5,7)),0))
   .toISOString().slice(0,10);
}
function localDay(instant:string,timezone:string):string{
 const parts=new Intl.DateTimeFormat("en-US",{timeZone:timezone,year:"numeric",month:"2-digit",day:"2-digit"})
   .formatToParts(new Date(instant));
 const value=(key:string)=>parts.find(p=>p.type===key)?.value??"";
 return value("year")+"-"+value("month")+"-"+value("day");
}
const titleDate=(date:string)=>new Date(date+"T12:00:00Z").toLocaleDateString("es-MX",
  {day:"numeric",month:"long",year:"numeric"});
function monthTitle(month:string){
 return new Date(month+"-15T12:00:00Z").toLocaleDateString("es-MX",{month:"long",year:"numeric"});
}
type DayInfo={date:string;worked:number;expected:number;cards:number;needsReview:boolean};
export default async function HistorialAsistenciaPage({searchParams}:{
 searchParams:Promise<{empresa?:string;mes?:string}>
}){
 const {empresa,mes}=await searchParams;
 const ctx=await asistenciaContext(empresa);
 if(!ctx||!ctx.employeeId||!ctx.canViewTimeTracking)notFound();
 const {employeeId,organizationId:org,timeZone}=ctx;
 const admin=createAdminSupabase();
 const {data:employee,error:employeeError}=await admin.from("tt_employees")
  .select("id,user_id,hired_on,terminated_on")
  .eq("organization_id",org).eq("id",employeeId).eq("user_id",ctx.userId).maybeSingle();
 if(employeeError||!employee)notFound();
 const employment=await readEmploymentGuard(admin,org,employee);
 const currentMonth=localDay(new Date().toISOString(),timeZone).slice(0,7);
 const firstMonth=employment.firstStart?.slice(0,7)??null;
 const eligible=firstMonth===null||firstMonth<=currentMonth;
 const requested=validMonth(mes)?mes:currentMonth;
 const selected=!eligible?currentMonth:
   requested>currentMonth?currentMonth:firstMonth&&requested<firstMonth?firstMonth:requested;
 const start=selected+"-01",end=monthEnd(selected);
 const from=employment.firstStart&&employment.firstStart>start?employment.firstStart:start;
 const lowerUtc=new Date(start+"T00:00:00Z");
 lowerUtc.setUTCDate(lowerUtc.getUTCDate()-2);
 const upperUtc=new Date(monthShift(selected,1)+"-01T00:00:00Z");
 upperUtc.setUTCDate(upperUtc.getUTCDate()+2);

 const [{data:cards,error:cardsError},{data:shifts,error:shiftsError}]=eligible?await Promise.all([
  ctx.supabase.from("tt_calculated_timecards")
   .select("id,work_date_local,worked_minutes,status").eq("organization_id",org)
   .eq("employee_id",employeeId).gte("work_date_local",from).lte("work_date_local",end)
   .order("work_date_local",{ascending:false}).limit(200),
  ctx.supabase.from("tt_shifts_scheduled")
   .select("id,start_utc,end_utc,expected_break_minutes,status").eq("organization_id",org)
   .eq("employee_id",employeeId).gte("start_utc",lowerUtc.toISOString())
   .lt("start_utc",upperUtc.toISOString()).neq("status","CANCELLED").limit(200)
 ]):[{data:[],error:null},{data:[],error:null}];
 const rows=new Map<string,DayInfo>();
 const ensure=(date:string)=>{
   const existing=rows.get(date);
   if(existing)return existing;
   const next={date,worked:0,expected:0,cards:0,needsReview:false};
   rows.set(date,next);
   return next;
 };
 for(const card of cards??[]){
   if(card.work_date_local<from||card.work_date_local>end||!employment.covers(card.work_date_local))continue;
   const row=ensure(card.work_date_local);
   row.worked+=Math.max(0,Number(card.worked_minutes)||0);
   row.cards++;
   row.needsReview ||= card.status==="NEEDS_REVIEW";
 }
 for(const shift of shifts??[]){
   const date=localDay(shift.start_utc,timeZone);
   if(date<from||date>end||!employment.covers(date))continue;
   // El calendario real de turnos es la única fuente de horas esperadas; nunca
   // extrapolar desde el contrato para días sin jornada planificada.
   if(shift.status==="ON_LEAVE")continue;
   const duration=(Date.parse(shift.end_utc)-Date.parse(shift.start_utc))/60000;
   if(!Number.isFinite(duration)||duration<=0)continue;
   ensure(date).expected+=Math.max(0,Math.round(duration)-Math.max(0,Number(shift.expected_break_minutes)||0));
 }
 const days=[...rows.values()].sort((a,b)=>b.date.localeCompare(a.date));
 const worked=days.reduce((sum,d)=>sum+d.worked,0);
 const planned=days.reduce((sum,d)=>sum+d.expected,0);
 const previous=monthShift(selected,-1),next=monthShift(selected,1);
 const canGoBack=eligible&&firstMonth!==null&&previous>=firstMonth;
 const canGoForward=eligible&&next<=currentMonth;
 const href=(month:string)=>"/asistencia/historial?empresa="+encodeURIComponent(org)+"&mes="+month;
 return <main className={s.page}>
  <section className={s.hero}>
   <p className={s.eyebrow}>GARCILOGA · CONTROL HORARIO</p><h1>Historial de asistencia</h1>
   <p className={s.lead}>Consulta tus jornadas reales desde la fecha de ingreso. Los meses anteriores no generan horas previstas, saldo negativo ni alertas.</p>
   <div className={s.row} style={{marginTop:12}}>
     <Link className={s.btnGhost} href={"/asistencia?empresa="+org}>Volver a mi asistencia</Link>
     <Link className={s.btnGhost} href={"/time-off?empresa="+org}>Time Off</Link>
   </div>
  </section>
  <section className={s.panel} aria-label="Selector de mes">
   <h2>{monthTitle(selected)}</h2>
   <div className={s.row}>
     {canGoBack?<Link className={s.btnGhost} href={href(previous)}>← Mes anterior</Link>
       :<span className={s.muted}>Primer mes disponible</span>}
     {canGoForward?<Link className={s.btnGhost} href={href(next)}>Mes siguiente →</Link>:
       <span className={s.muted}>Hasta el mes actual</span>}
   </div>
   {!employment.firstStart&&<p className={s.muted} style={{marginTop:12}}>Tu expediente todavía no tiene una fecha de ingreso confirmada. Pide a RR. HH. que la registre para consultar ciclos anteriores.</p>}
   {employment.firstStart&&<p className={s.muted} style={{marginTop:12}}>
     Fecha de ingreso: <strong>{titleDate(employment.firstStart)}</strong>.
     {employment.contractBased?" El historial respeta las vigencias contractuales registradas.":""}
    </p>}
  </section>
  {!eligible?<section className={s.panel}><h2>Tu contrato todavía no inicia</h2>
    <p>El historial de asistencia estará disponible a partir de la fecha de ingreso.</p>
   </section>:cardsError||shiftsError?<section className={s.panel}>
    <h2>No se pudo consultar el periodo</h2><p>Intenta de nuevo; no se mostraron horas estimadas sin comprobar turnos.</p>
   </section>:<>
   <div className={s.grid2}>
    <section className={s.panel}><h2>Horas trabajadas</h2><p className={s.name}>{fmtMinutes(worked)}</p><p className={s.muted}>Jornadas calculadas y registradas.</p></section>
    <section className={s.panel}><h2>Horas previstas</h2><p className={s.name}>{fmtMinutes(planned)}</p><p className={s.muted}>Solo turnos programados durante la vigencia laboral; no se estiman días sin turnos.</p></section>
   </div>
   <section className={s.panel}>
    <h2>Detalle diario</h2>
    {!days.length?<p className={s.empty}>No hay jornadas ni turnos registrados para este mes.</p>:
    <div className={s.tableWrap}><table className={s.table}>
     <thead><tr><th>Fecha</th><th>Trabajado</th><th>Previsto</th><th>Estado</th></tr></thead>
     <tbody>{days.map(day=><tr key={day.date}>
      <td>{titleDate(day.date)}</td><td>{fmtMinutes(day.worked)}</td><td>{fmtMinutes(day.expected)}</td>
      <td>{day.needsReview?"En revisión":day.cards?"Registrado":"Programado"}</td>
     </tr>)}</tbody>
    </table></div>}
    <p className={s.muted}>Los periodos aprobados y los fichajes originales se conservan; las correcciones deben solicitarse mediante el flujo autorizado.</p>
   </section>
  </>}
 </main>;
}
