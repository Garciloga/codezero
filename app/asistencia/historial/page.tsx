import Link from "next/link";
import {notFound} from "next/navigation";
import {createAdminSupabase} from "../../../lib/admin";
import {asistenciaContext} from "../../../lib/time-tracking/page-context";
import {loadAttendanceHistory} from "../../../lib/time-tracking/attendance-history-server";
import {
 isMonth,parseRange,monthStart,monthEnd,monthShift,localDay,
} from "../../../lib/time-tracking/attendance-history";
import {HistoryDownloads} from "./history-downloads";
import {HistoryView} from "./history-view";
import s from "../asistencia.module.css";
import { Button, DatePicker } from "../../ui";
import {localeContext} from "../../../lib/localization/server";
import {clockTimeLocale} from "../../../lib/horizonte/clock-panel";
import {DOWNLOAD_KEYS,historyText} from "../../../lib/horizonte/attendance-history";

export const dynamic="force-dynamic";
const titleDate=(date:string,locale:string)=>new Date(date+"T12:00:00Z").toLocaleDateString(locale,
  {weekday:"short",day:"numeric",month:"short",year:"numeric"});
const monthTitle=(month:string,locale:string)=>new Date(month+"-15T12:00:00Z").toLocaleDateString(locale,{month:"long",year:"numeric"});

export default async function HistorialAsistenciaPage({searchParams}:{
 searchParams:Promise<{empresa?:string;mes?:string;empleado?:string;desde?:string;hasta?:string}>
}){
 const {empresa,mes,empleado,desde,hasta}=await searchParams;
 const ctx=await asistenciaContext(empresa);
 if(!ctx||!ctx.canViewTimeTracking)notFound();
 const org=ctx.organizationId,timeZone=ctx.timeZone;
 const {locale}=await localeContext(),t=historyText(locale),dates=clockTimeLocale(locale);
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
 const title=range?titleDate(range.from,dates)+" – "+titleDate(range.to,dates):monthTitle(selected,dates);
 return <main className={s.page}>
  <section className={s.hero}>
   <p className={s.eyebrow}>{t("GARCILOGA · CONTROL HORARIO")}</p>
   <h1>{viewingOther&&result?.status==="ok"?t("Historial de {x}",{x:result.employee.displayName}):t("Historial de asistencia")}</h1>
   <p className={s.lead}>{t("Hoja de tiempo del periodo: turnos, marcas reales, horas previstas vs. trabajadas, horas extra, ausencias, anomalías y correcciones. Solo lectura. Nada se estima antes del ingreso ni después de la baja.")}</p>
   <div className={s.row} style={{marginTop:12}}>
     <Link className={s.btnGhost} href={viewingOther?"/asistencia/equipo?empresa="+org:"/asistencia?empresa="+org}>{viewingOther?t("Volver a asistencia del equipo"):t("Volver a mi asistencia")}</Link>
     {ctx.canViewTimeOff&&<Link className={s.btnGhost} href={"/time-off?empresa="+org}>Time Off</Link>}
   </div>
  </section>
  <section className={s.panel} aria-label={t("Selector de periodo")}>
   <h2>{title}</h2>
   <div className={s.row}>
     {!range&&<><Link className={s.btnGhost} href={monthHref(monthShift(selected,-1))}>← {t("Mes anterior")}</Link>
       {selected<currentMonth?<Link className={s.btnGhost} href={monthHref(monthShift(selected,1))}>{t("Mes siguiente")} →</Link>:<span className={s.muted}>{t("Hasta el mes actual")}</span>}</>}
     {range&&<Link className={s.btnGhost} href={monthHref(currentMonth)}>{t("Volver a vista mensual")}</Link>}
     {result?.status==="ok"&&<>
       <a className={s.btnGhost} href={csvHref} download>{t("Exportar CSV")}</a>
       <HistoryDownloads href={csvHref} stem={"historial-asistencia-"+effective.from+"-"+effective.to}
        copy={Object.fromEntries(DOWNLOAD_KEYS.map(k=>[k,t(k)]))}/>
     </>}
   </div>
   <form method="get" action="/asistencia/historial" className={s.row} style={{marginTop:12}}>
     <input type="hidden" name="empresa" value={org}/>
     {viewingOther&&<input type="hidden" name="empleado" value={targetId}/>}
     <DatePicker label={t("Desde")} name="desde" defaultValue={effective.from} mark="required" />
     <DatePicker label={t("Hasta")} name="hasta" defaultValue={effective.to} mark="required" />
     <Button variant="secondary" type="submit">{t("Ver rango")}</Button>
     <span className={s.muted}>{t("Máximo 62 días.")}</span>
   </form>
  </section>
  {result===null?<section className={s.panel}><h2>{t("Rango no válido")}</h2>
    <p role="alert">{t("Indica fechas válidas con «desde» anterior o igual a «hasta» y un máximo de 62 días.")}</p></section>:
   result.status==="error"?<section className={s.panel}><h2>{t("No se pudo consultar el periodo")}</h2>
    <p role="alert">{result.code==="HISTORY_TOO_LARGE"?t("El periodo tiene demasiados registros para mostrarse completo; acota el rango."):t("Intenta de nuevo.")} {t("No se muestran ceros ni totales estimados mientras la consulta no sea confiable.")}</p></section>:
   <HistoryView result={result} today={today} range={effective} locale={locale}/>}
 </main>;
}
