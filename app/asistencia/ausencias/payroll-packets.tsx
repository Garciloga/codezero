"use client";
import {useCallback,useEffect,useState} from "react";
import s from "./leave.module.css";
import {LeavePayrollConcepts} from "./payroll-concepts";
import {LeavePayrollTransfer} from "./payroll-transfer";

type Period={id:string;starts_on:string;ends_on:string;status:string;branch_id:string|null};
type Draft={id:string;shiftId:string;evidenceHash:string;approvedLeaveMinutes:number;
 presenceMinutes:number;handoffStatus:string};
type ManifestItem={draftId:string;employeeId:string;shiftId:string;reconciliationId:string;
 sourceHash:string;scheduledMinutes:number;presenceMinutes:number;approvedLeaveMinutes:number};
type PacketDetail={id:string;period_id:string;manifest_sha256:string;packet_sequence:number;
 manifest:{items:ManifestItem[];schemaVersion:string;disclaimer:string}};
type Packet={id:string;periodId:string;packetSequence:number;manifestSha256:string;
 preparedByActorId:string;itemCount:number;createdAt:string;
 documentReview:"PENDING_INDEPENDENT_REVIEW"|"ACKNOWLEDGE_FOR_PAYROLL_REVIEW"|"RETURN_FOR_REWORK";
 handoffState:"PENDING_INDEPENDENT_REVIEW"|"ACKNOWLEDGED_EVIDENCE"|"RETURNED"|"STALE"|"MAPPING_RETURNED"|"CLASSIFIED_AND_REVIEWED";
 conceptReview?:"PENDING_CLASSIFICATION"|"ACKNOWLEDGE_CONCEPT_MAPPING"|"RETURN_CONCEPT_MAPPING";
 payrollAuthorized:boolean;paid:boolean};
async function call<T>(url:string,body?:object):Promise<T>{
 const res=await fetch(url,{method:body?"POST":"GET",credentials:"same-origin",cache:"no-store",
  headers:body?{"Content-Type":"application/json"}:undefined,
  body:body?JSON.stringify(body):undefined});
 const data=await res.json().catch(()=>({}));
 if(!res.ok)throw Error(String(data.detail??data.error??"Operación fallida"));
 return data as T;
}
export function LeavePayrollPackets({organizationId}:{organizationId:string}){
 const [periods,setPeriods]=useState<Period[]>([]);
 const [drafts,setDrafts]=useState<Draft[]>([]);
 const [packets,setPackets]=useState<Packet[]>([]);
 const [actorId,setActorId]=useState("");
 const [ownerCanAttest,setOwnerCanAttest]=useState(false);
 const [inspected,setInspected]=useState<PacketDetail|null>(null);
 const [periodId,setPeriodId]=useState("");
 const [chosen,setChosen]=useState<string[]>([]);
 const [busy,setBusy]=useState(false);
 const [notice,setNotice]=useState("");
 const reload=useCallback(async()=>{
  const qs="?organizationId="+encodeURIComponent(organizationId);
  const [periodResult,draftResult,packetResult]=await Promise.all([
   call<{periods:Period[]}>("/api/v1/leave/payroll/periods"+qs),
   call<{candidates:Draft[]}>("/api/v1/leave/payroll/handoff"+qs),
   call<{packets:Packet[];actorId:string;canAttest:boolean}>("/api/v1/leave/payroll/packets"+qs)
  ]);
  setPeriods(periodResult.periods);setDrafts(draftResult.candidates);
  setPackets(packetResult.packets);setActorId(packetResult.actorId);
   setOwnerCanAttest(packetResult.canAttest);
  setPeriodId(old=>periodResult.periods.some(p=>p.id===old)?old:periodResult.periods[0]?.id??"");
 },[organizationId]);
 useEffect(()=>{void reload().catch(err=>setNotice((err as Error).message));},[reload]);
 const inspect=async(id:string)=>{
  if(inspected?.id===id){setInspected(null);return;}
  setBusy(true);setNotice("");
  try{
   const qs="?organizationId="+encodeURIComponent(organizationId);
   const r=await call<{packet:PacketDetail}>("/api/v1/leave/payroll/packets/"+id+qs);
   setInspected(r.packet);
  }catch(e){setNotice((e as Error).message);}finally{setBusy(false);}
 };
 const prepared=async()=>{
  if(!periodId||!chosen.length)return;
  setBusy(true);setNotice("");
  try{
   const r=await call<{packet:{packetId:string;manifestSha256:string}}>(
    "/api/v1/leave/payroll/packets",{
     organizationId,periodId,draftIds:chosen,idempotencyKey:crypto.randomUUID()
    });
   setNotice("Paquete "+r.packet.packetId.slice(0,8)+
    " creado con SHA-256. Debe revisarlo otra persona administradora. No autoriza pagos.");
   setChosen([]);setInspected(null);await reload();
  }catch(e){setNotice((e as Error).message);}finally{setBusy(false);}
 };
 const review=async(id:string,decision:"ACKNOWLEDGE_FOR_PAYROLL_REVIEW"|"RETURN_FOR_REWORK")=>{
  const prompt=decision==="RETURN_FOR_REWORK"
   ?"Describe lo que debe corregirse (mínimo 10 caracteres):"
   :"Confirma qué documentación se revisó (mínimo 10 caracteres):";
  const reason=window.prompt(prompt);
  if(!reason||reason.trim().length<10)return;
  setBusy(true);setNotice("");
  try{
   await call("/api/v1/leave/payroll/packets/"+id+"/review",{
    organizationId,decision,reason:reason.trim(),idempotencyKey:crypto.randomUUID()
   });
   setNotice(decision==="RETURN_FOR_REWORK"
     ?"Paquete devuelto. Se conserva su historial y es posible preparar otra versión."
     :"Segunda revisión documental registrada. No se autorizaron ni enviaron pagos.");
   setInspected(null);await reload();
  }catch(e){setNotice((e as Error).message);}finally{setBusy(false);}
 };
 const ready=drafts.filter(x=>x.handoffStatus==="READY_FOR_MANUAL_MAPPING");
 return <section className={s.preview} aria-label="Paquetes de evidencia para nómina">
  <p className={s.eyebrow}>NÓMINA · REVISIÓN DOCUMENTAL</p>
  <h2>Paquetes con doble revisión</h2>
  <p className={s.muted}>Esta función reúne únicamente evidencia de presencia y ausencias aprobadas. Cada paquete contiene una huella SHA-256 y necesita una segunda persona administradora. No calcula salarios, no produce exportaciones pagables ni envía dinero.</p>
  <div className={s.form}>
   <label>Periodo abierto
    <select value={periodId} onChange={e=>setPeriodId(e.target.value)}>
     {!periods.length&&<option value="">No existen periodos disponibles</option>}
     {periods.map(p=><option key={p.id} value={p.id}>
      {p.starts_on} — {p.ends_on} ({p.status})
     </option>)}
    </select>
   </label>
   <div className={s.requestList}>
    {ready.length===0?<p className={s.muted}>No hay comprobantes elegibles para un paquete nuevo.</p>:
     ready.map(d=><label key={d.id} className={s.request}>
      <input type="checkbox" checked={chosen.includes(d.id)} onChange={e=>
       setChosen(prev=>e.target.checked?[...prev,d.id]:prev.filter(x=>x!==d.id))}/>
      <span>Turno {d.shiftId.slice(0,8)} · Ausencia {d.approvedLeaveMinutes} min ·
       Evidencia {d.evidenceHash.slice(0,12)}…</span>
     </label>)
    }
   </div>
   <button type="button" className={s.primary} disabled={busy||!periodId||chosen.length===0}
    onClick={()=>void prepared()}>Crear paquete documental ({chosen.length})</button>
  </div>
  <h3>Historial de paquetes</h3>
  <div className={s.requestList}>
   {!packets.length?<p className={s.muted}>Aún no hay paquetes.</p>:
    packets.slice(0,30).map(p=><article className={s.request} key={p.id}>
     <div>
      <strong>{p.handoffState==="ACKNOWLEDGED_EVIDENCE"?"Revisado documentalmente":
       p.handoffState==="RETURNED"?"Devuelto para corrección":
       p.handoffState==="STALE"?"Comprobante obsoleto":
        p.handoffState==="MAPPING_RETURNED"?"Mapeo devuelto":
        p.handoffState==="CLASSIFIED_AND_REVIEWED"?"Clasificación verificada":"Pendiente de segunda revisión"}</strong>
      <p>Paquete #{p.packetSequence} · {p.itemCount} comprobante(s) ·
       {new Date(p.createdAt).toLocaleString("es-MX")}</p>
      <p>SHA-256 {p.manifestSha256.slice(0,20)}…</p>
      <p className={s.muted}>Sin autorización de nómina ni pagos realizados</p>
     </div>
     <div className={s.actions}>
      <span className={s.tag}>{p.handoffState}</span>
      <button type="button" disabled={busy} onClick={()=>void inspect(p.id)}>
       {inspected?.id===p.id?"Ocultar detalle":"Ver comprobantes"}
      </button>
      {p.documentReview==="PENDING_INDEPENDENT_REVIEW"&&p.preparedByActorId!==actorId&&
       inspected?.id===p.id&&
       <>
        {p.handoffState!=="STALE"&&<button type="button" disabled={busy}
         onClick={()=>void review(p.id,"ACKNOWLEDGE_FOR_PAYROLL_REVIEW")}>
         Confirmar documentación</button>}
        <button type="button" disabled={busy}
         onClick={()=>void review(p.id,"RETURN_FOR_REWORK")}>Devolver</button>
       </>}
     </div>
     {inspected?.id===p.id&&<div className={s.requestList}>
      <p className={s.muted}>Manifiesto {inspected.manifest.schemaVersion}.
       Esta información describe evidencia documental, no horas pagables.</p>
      {inspected.manifest.items.map(item=><div key={item.draftId} className={s.request}>
       <div>
        <strong>Empleado {item.employeeId.slice(0,8)} · Turno {item.shiftId.slice(0,8)}</strong>
        <p>Turno programado: {item.scheduledMinutes} min · Presencia: {item.presenceMinutes} min ·
         Ausencia aprobada: {item.approvedLeaveMinutes} min</p>
        <p>Comprobante: {item.reconciliationId.slice(0,8)} · Origen: {item.sourceHash}</p>
       </div>
      </div>)}
     </div>}
     {inspected?.id===p.id&&p.documentReview==="ACKNOWLEDGE_FOR_PAYROLL_REVIEW"&&
      <LeavePayrollConcepts organizationId={organizationId} packetId={p.id}
       actorId={actorId} preparedBy={p.preparedByActorId}
       documentReview={p.documentReview} handoffState={p.handoffState}
       onUpdated={()=>{void reload().catch(e=>setNotice((e as Error).message));}}/>}
     {inspected?.id===p.id&&p.conceptReview==="ACKNOWLEDGE_CONCEPT_MAPPING"&&
      <LeavePayrollTransfer organizationId={organizationId} packetId={p.id}
       canAttest={ownerCanAttest}/>}
    </article>)
   }
  </div>
  {notice&&<p className={s.notice} role="status">{notice}</p>}
 </section>;
}
