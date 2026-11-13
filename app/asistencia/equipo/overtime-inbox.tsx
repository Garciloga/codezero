"use client";
import {useRef,useState} from "react";
import {useRouter} from "next/navigation";
import {postJson,explain} from "../api";
import s from "../asistencia.module.css";
export type OvertimeInboxItem={
 id:string;employeeId:string;employeeName:string;workDate:string;minutes:number;reason:string;
 stage:number;createdAt:string;
};
export function OvertimeInbox({organizationId,items,canEdit}:{organizationId:string;items:OvertimeInboxItem[];canEdit:boolean}){
 const router=useRouter();
 const [busy,setBusy]=useState(()=>new Set<string>()),[error,setError]=useState("");
 const deciding=useRef(new Set<string>());
 async function decide(id:string,decision:"APPROVE"|"REJECT"){
  if(!canEdit||deciding.current.has(id))return;
  deciding.current.add(id);
  try{
  const reason=decision==="REJECT"?window.prompt("Motivo del rechazo (al menos 5 caracteres)")??"":"";
  if(decision==="REJECT"&&reason.trim().length<5)return;
  setBusy(previous=>new Set(previous).add(id));setError("");
  const result=await postJson("/api/v1/overtime/requests/"+id+"/decision",{
   organizationId,decision,reason,idempotencyKey:crypto.randomUUID()
  });
  if(!result.ok){setError(result.data?.detail as string||explain(result.code));return;}
  router.refresh();
  }finally{
   deciding.current.delete(id);
   setBusy(previous=>{if(!previous.has(id))return previous;const next=new Set(previous);next.delete(id);return next;});
  }
 }
 return <section className={s.panel} aria-labelledby="ot-inbox">
  <h2 id="ot-inbox">Inbox · Solicitudes de tiempo extra ({items.length})</h2>
  <p className={s.muted}>Solo puedes resolver etapas asignadas a ti. El segundo y tercer aprobador reciben la solicitud después de la autorización anterior.</p>
  {!items.length?<p className={s.empty}>No tienes solicitudes de horas extra pendientes.</p>:
   <ul className={s.list}>{items.map(i=><li key={i.id}>
    <div><p className={s.name}>{i.employeeName} · {i.workDate} · {(i.minutes/60).toFixed(2)} h</p>
     <p className={s.muted}>Nivel {i.stage} · {i.reason}</p></div>
    {canEdit?<span className={s.row}><button type="button" className={s.btn} disabled={busy.has(i.id)} onClick={()=>decide(i.id,"APPROVE")}>Aprobar</button>
      <button type="button" className={s.btnGhost} disabled={busy.has(i.id)} onClick={()=>decide(i.id,"REJECT")}>Rechazar</button></span>:<span className={s.muted}>Solo consulta</span>}
   </li>)}</ul>}
  {error&&<p role="alert" className={s.bad}>{error}</p>}
 </section>;
}
