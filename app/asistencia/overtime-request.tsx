"use client";
import {useCallback,useEffect,useState} from "react";
import {postJson,explain} from "./api";
import s from "./asistencia.module.css";
import { useLanguage } from "../components/localization/provider";
import { attendanceText } from "../../lib/horizonte/attendance-page";
import { parseDate } from "@internationalized/date";
import { Button, DatePicker, TextArea, TextField } from "../ui";

/** Motivos que devuelve el servidor y que la persona puede resolver; los demás usan el mensaje general. */
const SUBMIT_ERROR:Record<string,string>={
 OVERTIME_DIRECT_MANAGER_NOT_CONFIGURED:"Tu jefe directo no está configurado. Pide a Recursos Humanos que lo asigne.",
 OVERTIME_NO_DISTINCT_HR_APPROVER:"No hay otra persona de Recursos Humanos que pueda aprobar tu solicitud. Avisa a tu administrador.",
 OVERTIME_OUTSIDE_EMPLOYMENT:"Esa fecha está fuera de tu contrato. Consulta con Recursos Humanos.",
 OVERTIME_EMPLOYEE_UNAVAILABLE:"No tienes ficha de empleado."
};
type RequestItem={id:string;work_date_local:string;requested_minutes:number;reason:string;status:string};
export function OvertimeRequest({organizationId}:{organizationId:string}){
 const t=attendanceText(useLanguage().locale);
 const [day,setDay]=useState(()=>{
  const now=new Date();
  return new Date(now.getTime()-now.getTimezoneOffset()*60_000).toISOString().slice(0,10);
 });
 const [hours,setHours]=useState("1");
 const [reason,setReason]=useState("");
 const [requests,setRequests]=useState<RequestItem[]>([]);
 const [pending,setPending]=useState(false),[notice,setNotice]=useState("");
 const refresh=useCallback(async()=>{
  try{
   const r=await fetch("/api/v1/overtime/requests?organizationId="+encodeURIComponent(organizationId),{cache:"no-store"});
   if(r.ok){const d=await r.json();setRequests(Array.isArray(d.requests)?d.requests:[]);}
  }catch{setNotice(t("No fue posible actualizar las solicitudes."));}
 },[organizationId,t]);
 useEffect(()=>{void refresh();},[refresh]);
 async function submit(e:React.FormEvent){
  e.preventDefault();setNotice("");
  const minutes=Math.round(Number(hours)*60);
  if(!Number.isInteger(minutes)||minutes<1||minutes>720){setNotice(t("Solicita entre 1 minuto y 12 horas."));return;}
  if(reason.trim().length<5){setNotice(t("Escribe el motivo con al menos 5 caracteres."));return;}
  if(!day){setNotice(t("Elige la fecha."));return;}
  setPending(true);
  const r=await postJson<{status:string}>("/api/v1/overtime/requests",{
   organizationId,workDate:day,minutes,reason,idempotencyKey:crypto.randomUUID()
  });
  setPending(false);
  if(!r.ok){setNotice(t(SUBMIT_ERROR[String(r.data?.detail)]??SUBMIT_ERROR[r.code]??explain(r.code)));return;}
  setReason("");setNotice(r.data.status==="APPROVED"?t("Solicitud autorizada según el flujo configurado."):t("Solicitud enviada al inbox del responsable."));
  void refresh();
 }
 return <section id="solicitudes-horas-extra" className={s.panel} aria-label={t("Solicitudes de horas extra")}>
  <h2>{t("Solicitar horas extra")}</h2>
  <p className={s.muted}>{t("Solicita la autorización antes de trabajar tiempo adicional. La aprobación no sustituye el registro real de asistencia.")}</p>
  <form onSubmit={submit} className={s.form+" gui-form"} noValidate>
   <div className={s.row}>
    <DatePicker label={t("Fecha")} mark="required" value={day?parseDate(day):null} onChange={value=>setDay(value?value.toString():"")} isDisabled={pending} />
    <TextField label={t("Horas solicitadas")} inputMode="decimal" hint={t("De 0.25 a 12 horas.")} value={hours} onChange={setHours} isDisabled={pending} />
   </div>
   <TextArea label={t("Motivo")} mark="required" rows={2} value={reason} onChange={setReason} maxLength={1500} isDisabled={pending} />
   <Button type="submit" loading={pending} loadingText={t("Enviando…")}>{t("Enviar solicitud")}</Button>
   {notice&&<p role="status" className={s.muted}>{notice}</p>}
  </form>
  <h3>{t("Mis solicitudes")}</h3>
  {!requests.length?<p className={s.empty}>{t("Todavía no tienes solicitudes.")}</p>:
   <ul className={s.list}>{requests.map(r=><li key={r.id}><span><strong>{r.work_date_local}</strong> · {(r.requested_minutes/60).toFixed(2)} h <span className={s.muted}>· {r.reason}</span></span>
    <span className={s.badge}>{({PENDING:t("En revisión"),APPROVED:t("Aprobada"),REJECTED:t("Rechazada")} as Record<string,string>)[r.status]??r.status}</span></li>)}</ul>}
 </section>;
}
