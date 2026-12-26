"use client";
import LocalizedClient from "../../components/localization/client";
import {useLanguage} from "../../components/localization/provider";
import {useCallback,useEffect,useState} from "react";
import s from "./leave.module.css";
import { Button, DatePicker, Select, TextArea, TextField } from "../../ui";
type Shift={requestId:string;shiftId:string;employeeId:string;
 startUtc:string;endUtc:string;breakMinutes:number};
type Alert={id:string;requestId:string;shiftId:string;createdAt:string;
 changeType:"PROPOSED"|"APPLIED";oldShift:{startUtc:string;endUtc:string};
 newShift:{startUtc:string;endUtc:string};deltaSha256:string;
 reviewAction:string|null;reviewReason:string|null;proposalReason:string|null};
async function call<T>(u:string,b?:object):Promise<T>{
 const r=await fetch(u,{method:b?"POST":"GET",credentials:"same-origin",cache:"no-store",
 headers:b?{"Content-Type":"application/json"}:undefined,
 body:b?JSON.stringify(b):undefined});
 const v=await r.json().catch(()=>({}));
 if(!r.ok)throw Error(String(v.detail??v.error??"No se pudo guardar el cambio"));
 return v as T;
}
function asLocal(date:string){
 const d=new Date(date);
 return Number.isFinite(d.getTime())?
  new Date(d.getTime()-d.getTimezoneOffset()*60_000).toISOString().slice(0,16):"";
}
export function LeaveShiftChangeReview({organizationId}:{organizationId:string}){
  const {t: translated} = useLanguage();
 const [shifts,setShifts]=useState<Shift[]>([]);
 const [alerts,setAlerts]=useState<Alert[]>([]);
 const [selected,setSelected]=useState("");
 const [start,setStart]=useState("");
 const [end,setEnd]=useState("");
 const [breakMinutes,setBreakMinutes]=useState("0");
 const [reason,setReason]=useState("");
 const [busy,setBusy]=useState(false);
 const [notice,setNotice]=useState("");
 const load=useCallback(async()=>{
  const qs="?organizationId="+encodeURIComponent(organizationId);
  const [eligible,open]=await Promise.all([
   call<{eligible:Shift[]}>("/api/v1/leave/shift-changes/eligible"+qs),
   call<{alerts:Alert[]}>("/api/v1/leave/shift-changes"+qs)
  ]);
  setShifts(eligible.eligible);setAlerts(open.alerts);
 },[organizationId]);
 useEffect(()=>{void load().catch(e=>setNotice((e as Error).message));},[load]);
 function choose(id:string){
  setSelected(id);
  const x=shifts.find(x=>x.requestId+"|"+x.shiftId===id);
  if(!x)return;
  setStart(asLocal(x.startUtc));setEnd(asLocal(x.endUtc));
  setBreakMinutes(String(x.breakMinutes));
 }
 async function propose(){
  const x=shifts.find(x=>x.requestId+"|"+x.shiftId===selected);
  if(!x)return;
  setBusy(true);setNotice("");
  try{
   await call("/api/v1/leave/shift-changes",{
    organizationId,mode:"PROPOSE",requestId:x.requestId,shiftId:x.shiftId,
    startUtc:new Date(start).toISOString(),endUtc:new Date(end).toISOString(),
    breakMinutes:Number(breakMinutes),reason:reason.trim(),idempotencyKey:crypto.randomUUID()
   });
   setNotice("Propuesta registrada para revisión. El turno y la ausencia aprobada siguen sin cambios.");
   setReason("");await load();
  }catch(e){setNotice((e as Error).message);}finally{setBusy(false);}
 }
 async function review(a:Alert,decision:"ACKNOWLEDGED_FOR_MANUAL_REVIEW"|"ESCALATED_FOR_CORRECTION"){
  const explanation=window.prompt(translated("Deja el motivo de la revisión (mínimo 10 caracteres):"));
  if(!explanation||explanation.trim().length<10)return;
  setBusy(true);setNotice("");
  try{
   await call("/api/v1/leave/shift-changes",{
    organizationId,mode:"REVIEW",alertId:a.id,decision,
    reason:explanation.trim(),idempotencyKey:crypto.randomUUID()
   });
   setNotice("Decisión registrada. No se modificaron turnos ni saldos.");
   await load();
  }catch(e){setNotice((e as Error).message);}finally{setBusy(false);}
 }
 const valid=!!selected&&!!start&&!!end&&
  Number.isFinite(Date.parse(start))&&Number.isFinite(Date.parse(end))&&
  Date.parse(end)>Date.parse(start)&&reason.trim().length>=10&&
  Number.isInteger(Number(breakMinutes))&&Number(breakMinutes)>=0;
 return <LocalizedClient><section id="leave-shift-changes" className={s.preview} aria-label="Propuestas de cambios de turno y permisos">
  <p className={s.eyebrow}>TURNOS · AUSENCIAS APROBADAS</p>
  <h2>Cambios de horario con revisión</h2>
  <p className={s.muted}>Los turnos con permisos parciales aprobados están bloqueados contra cambios directos. Puedes proponer un horario distinto y registrar la revisión, sin alterar horas autorizadas, fichajes ni saldos. Las correcciones efectivas requieren un procedimiento separado.</p>
  <div className={s.form}>
   <Select label="Solicitud y turno protegido" placeholder="Selecciona un turno" value={selected||null} onChange={choose} options={shifts.map(x=>({ id: x.requestId+"|"+x.shiftId, label: `Solicitud ${x.requestId.slice(0,8)} · ${new Date(x.startUtc).toLocaleString("es-MX")}` }))} />
   <div className={s.two}>
    <DatePicker label="Inicio propuesto" valueText={start} onTextChange={e=>setStart(e)} withTime />
    <DatePicker label="Fin propuesto" valueText={end} onTextChange={e=>setEnd(e)} withTime />
   </div>
   <TextField label="Descanso propuesto (minutos)" value={breakMinutes} onChange={e=>setBreakMinutes(e)} inputMode="numeric" />
   <TextArea label="Motivo del ajuste" value={reason} onChange={e=>setReason(e)} rows={2} />
   <Button onClick={()=>void propose()} disabled={busy||!valid}>Proponer para revisión, sin modificar turno</Button>
  </div>
  <h3>Historial de cambios y propuestas</h3>
  <div className={s.requestList}>
   {!alerts.length?<p className={s.muted}>No hay cambios pendientes registrados.</p>:
    alerts.slice(0,50).map(a=><article className={s.request} key={a.id}>
     <div>
      <strong>{a.changeType==="PROPOSED"?"Cambio propuesto":"Cambio aplicado anteriormente"}</strong>
      <p>Solicitud {a.requestId.slice(0,8)} · Turno {a.shiftId.slice(0,8)}</p>
      <p>Anterior: {new Date(a.oldShift.startUtc).toLocaleString("es-MX")} — {new Date(a.oldShift.endUtc).toLocaleString("es-MX")}</p>
      <p>Propuesto: {new Date(a.newShift.startUtc).toLocaleString("es-MX")} — {new Date(a.newShift.endUtc).toLocaleString("es-MX")}</p>
      {a.proposalReason&&<p>Motivo: {a.proposalReason}</p>}
      <p className={s.muted}>Auditoría {a.deltaSha256.slice(0,16)}… · {a.reviewAction??"Sin revisar"}</p>
     </div>
     {!a.reviewAction&&<div className={s.actions}>
      <Button variant="secondary" onClick={()=>void review(a,
       "ACKNOWLEDGED_FOR_MANUAL_REVIEW")} disabled={busy}>Revisión registrada</Button>
      <Button variant="secondary" onClick={()=>void review(a,
       "ESCALATED_FOR_CORRECTION")} disabled={busy}>Escalar para corrección</Button>
     </div>}
    </article>)}
  </div>
  {notice&&<p className={s.notice} role="status">{notice}</p>}
 </section></LocalizedClient>;
}
