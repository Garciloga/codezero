"use client";
import {useCallback,useEffect,useState} from "react";
import {postJson,explain} from "./api";
import s from "./asistencia.module.css";
import { parseDate } from "@internationalized/date";
import { Button, DatePicker, TextArea, TextField } from "../ui";

type RequestItem={id:string;work_date_local:string;requested_minutes:number;reason:string;status:string};
export function OvertimeRequest({organizationId}:{organizationId:string}){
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
  }catch{setNotice("No fue posible actualizar las solicitudes.");}
 },[organizationId]);
 useEffect(()=>{void refresh();},[refresh]);
 async function submit(e:React.FormEvent){
  e.preventDefault();setNotice("");
  const minutes=Math.round(Number(hours)*60);
  if(!Number.isInteger(minutes)||minutes<1||minutes>720){setNotice("Solicita entre 1 minuto y 12 horas.");return;}
  if(reason.trim().length<5){setNotice("Escribe el motivo con al menos 5 caracteres.");return;}
  if(!day){setNotice("Elige la fecha.");return;}
  setPending(true);
  const r=await postJson<{status:string}>("/api/v1/overtime/requests",{
   organizationId,workDate:day,minutes,reason,idempotencyKey:crypto.randomUUID()
  });
  setPending(false);
  if(!r.ok){setNotice(r.data?.detail as string||explain(r.code));return;}
  setReason("");setNotice(r.data.status==="APPROVED"?"Solicitud autorizada según el flujo configurado.":"Solicitud enviada al inbox del responsable.");
  void refresh();
 }
 return <section id="solicitudes-horas-extra" className={s.panel} aria-label="Solicitudes de horas extra">
  <h2>Solicitar horas extra</h2>
  <p className={s.muted}>Solicita la autorización antes de trabajar tiempo adicional. La aprobación no sustituye el registro real de asistencia.</p>
  <form onSubmit={submit} className={s.form+" gui-form"} noValidate>
   <div className={s.row}>
    <DatePicker label="Fecha" mark="required" value={day?parseDate(day):null} onChange={value=>setDay(value?value.toString():"")} isDisabled={pending} />
    <TextField label="Horas solicitadas" inputMode="decimal" hint="De 0.25 a 12 horas." value={hours} onChange={setHours} isDisabled={pending} />
   </div>
   <TextArea label="Motivo" mark="required" rows={2} value={reason} onChange={setReason} maxLength={1500} isDisabled={pending} />
   <Button type="submit" loading={pending} loadingText="Enviando…">Enviar solicitud</Button>
   {notice&&<p role="status" className={s.muted}>{notice}</p>}
  </form>
  <h3>Mis solicitudes</h3>
  {!requests.length?<p className={s.empty}>Todavía no tienes solicitudes.</p>:
   <ul className={s.list}>{requests.map(r=><li key={r.id}><span><strong>{r.work_date_local}</strong> · {(r.requested_minutes/60).toFixed(2)} h <span className={s.muted}>· {r.reason}</span></span>
    <span className={s.badge}>{({PENDING:"En revisión",APPROVED:"Aprobada",REJECTED:"Rechazada"} as Record<string,string>)[r.status]??r.status}</span></li>)}</ul>}
 </section>;
}
