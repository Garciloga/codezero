"use client";
import {useCallback,useEffect,useState} from "react";
import s from "./leave.module.css";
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
  const explanation=window.prompt("Deja el motivo de la revisión (mínimo 10 caracteres):");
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
 return <section className={s.preview} aria-label="Propuestas de cambios de turno y permisos">
  <p className={s.eyebrow}>TURNOS · AUSENCIAS APROBADAS</p>
  <h2>Cambios de horario con revisión</h2>
  <p className={s.muted}>Los turnos con permisos parciales aprobados están bloqueados contra cambios directos. Puedes proponer un horario distinto y registrar la revisión, sin alterar horas autorizadas, fichajes ni saldos. Las correcciones efectivas requieren un procedimiento separado.</p>
  <div className={s.form}>
   <label>Solicitud y turno protegido
    <select value={selected} onChange={e=>choose(e.target.value)}>
     <option value="">Selecciona un turno</option>
     {shifts.map(x=><option key={x.requestId+"|"+x.shiftId}
      value={x.requestId+"|"+x.shiftId}>
      Solicitud {x.requestId.slice(0,8)} · {new Date(x.startUtc).toLocaleString("es-MX")}
     </option>)}
    </select>
   </label>
   <div className={s.two}>
    <label>Inicio propuesto<input type="datetime-local" value={start}
     onChange={e=>setStart(e.target.value)}/></label>
    <label>Fin propuesto<input type="datetime-local" value={end}
     onChange={e=>setEnd(e.target.value)}/></label>
   </div>
   <label>Descanso propuesto (minutos)
    <input type="number" min={0} max={480} step={1} value={breakMinutes}
     onChange={e=>setBreakMinutes(e.target.value)}/>
   </label>
   <label>Motivo del ajuste<textarea value={reason} rows={2}
    onChange={e=>setReason(e.target.value)}/></label>
   <button className={s.primary} type="button" disabled={busy||!valid}
    onClick={()=>void propose()}>Proponer para revisión, sin modificar turno</button>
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
      <button type="button" disabled={busy} onClick={()=>void review(a,
       "ACKNOWLEDGED_FOR_MANUAL_REVIEW")}>Revisión registrada</button>
      <button type="button" disabled={busy} onClick={()=>void review(a,
       "ESCALATED_FOR_CORRECTION")}>Escalar para corrección</button>
     </div>}
    </article>)}
  </div>
  {notice&&<p className={s.notice} role="status">{notice}</p>}
 </section>;
}
