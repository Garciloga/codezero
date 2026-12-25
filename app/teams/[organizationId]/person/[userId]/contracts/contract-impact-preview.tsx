"use client";
import LocalizedClient from "../../../../../components/localization/client";
import {useRef,useState} from "react";
import ui from "./contracts.module.css";
import { Button, DatePicker, TextArea } from "../../../../../ui";

type ImpactPreview={
  status:"SAFE"|"REVIEW_REQUIRED"|"UNCHANGED";
  oldStart:string;newStart:string;requiresReview:boolean;
  affectedDateRange:{from:string;to:string}|null;
  blockers:Record<string,boolean>;
  counts:Record<string,number>;
};
const COUNTS:[string,string][]=[
 ["contractDocuments","Documentos contractuales"],
 ["leaveBuckets","Bolsas de vacaciones"],
 ["leaveLedgerEntries","Movimientos del libro de vacaciones"],
 ["leaveRequests","Solicitudes de ausencia"],
 ["leaveRequestsAtDateBoundary","Solicitudes que cruzan las fechas"],
 ["workSessions","Jornadas registradas"],
 ["sessionsAtDateBoundary","Jornadas dentro del tramo afectado"],
 ["rawPunches","Fichajes originales"],
 ["timecards","Hojas de asistencia calculadas"],
 ["scheduledShifts","Turnos programados"],
 ["employeeSignedPeriods","Periodos firmados por el empleado"],
 ["supervisorApprovedPeriods","Periodos aprobados por supervisor"],
 ["closedPeriods","Periodos cerrados o exportados"],
 ["leavePolicyAssignments","Asignaciones de Time Off"],
 ["trackingPolicyAssignments","Asignaciones de Time Tracking"],
];
const DATE=/^\d{4}-\d{2}-\d{2}$/;

export function ContractImpactPreview({
 endpoint,organizationId,employeeUserId,contractId,startedOn,endedOn
}:{
 endpoint:string;organizationId:string;employeeUserId:string;contractId:string;
 startedOn:string;endedOn:string|null;
}){
 const [newStart,setNewStart]=useState(startedOn);
 const [reason,setReason]=useState("");
 const [preview,setPreview]=useState<ImpactPreview|null>(null);
 const [verified,setVerified]=useState("");
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState("");
 const sequence=useRef(0);
 const reset=()=>{sequence.current++;setPreview(null);setVerified("");setError("");setBusy(false);};
 const ready=!!preview && preview.status!=="UNCHANGED" &&
   verified===newStart+"|"+reason && !busy;
 async function inspect(){
   if(!DATE.test(newStart)||!reason.trim()||reason.trim().length<10||reason.length>500){
     setError("Ingresa una fecha válida y un motivo de 10 a 500 caracteres.");
     return;
   }
   setBusy(true);setError("");setPreview(null);
   const serial=++sequence.current;
   try{
     const target=new URL("/api/hr/employee-contracts/impact",window.location.origin);
     target.searchParams.set("organizationId",organizationId);
     target.searchParams.set("employeeUserId",employeeUserId);
     target.searchParams.set("contractId",contractId);
     target.searchParams.set("newStart",newStart);
     const response=await fetch(target.toString(),{credentials:"same-origin",cache:"no-store"});
     const result=await response.json() as ImpactPreview&{error?:string};
     if(serial!==sequence.current)return;
     if(!response.ok||!["SAFE","REVIEW_REQUIRED","UNCHANGED"].includes(result.status))
       throw Error(result.error??"PREVIEW_UNAVAILABLE");
     setPreview(result);
     setVerified(newStart+"|"+reason);
   }catch{
     if(serial===sequence.current)setError("No fue posible calcular el impacto. No se cambió el contrato.");
   }finally{
     if(serial===sequence.current)setBusy(false);
   }
 }
 return <LocalizedClient><form action={endpoint} method="post" onSubmit={e=>{if(!ready)e.preventDefault();}}>
   <input type="hidden" name="employee_user_id" value={employeeUserId}/>
   <input type="hidden" name="contract_id" value={contractId}/>
   <DatePicker label="Nueva fecha de inicio" name="new_start_date" valueText={newStart} onTextChange={e=>{setNewStart(e);reset();}} mark="required" />
   <TextArea label="Motivo de la corrección (mínimo 10 caracteres)" name="correction_reason" maxLength={500} minLength={10} placeholder="Explica qué evidencia justifica corregir la fecha" value={reason} onChange={e=>{setReason(e);reset();}} isRequired rows={3} />
   <div className={ui.formActions}>
     <Button variant="secondary" onClick={inspect} disabled={busy}>
       {busy?"Comprobando…":"Revisar impacto"}
     </Button>
     <Button type="submit" name="action" value="correct_start" disabled={!ready}>
       Solicitar / aplicar corrección segura
     </Button>
   </div>
   {error&&<p role="alert" className={ui.impactError}>{error}</p>}
   {preview&&<section className={ui.impactPanel} aria-live="polite" aria-label="Impacto de la fecha de ingreso">
     <h4>{preview.status==="SAFE"?"Sin bloqueos históricos detectados":
       preview.status==="UNCHANGED"?"La fecha no cambiaría":
       "Requiere conciliación supervisada"}</h4>
     <p className={ui.muted}>
       Fecha original: {preview.oldStart} · Propuesta: {preview.newStart}.
       {preview.affectedDateRange&&
         " Tramo afectado: "+preview.affectedDateRange.from+" al "+preview.affectedDateRange.to+"."}
     </p>
     <p className={ui.muted}>Registros existentes para este empleado y organización
       (el total histórico puede incluir registros fuera del tramo afectado):</p>
     <div className={ui.impactGrid}>
       {COUNTS.map(([key,label])=><div key={key} className={ui.impactItem}>
         <span>{label}</span><strong>{Number(preview.counts?.[key]??0).toLocaleString("es-MX")}</strong>
       </div>)}
     </div>
     <p className={ui.muted}>
       {preview.status==="REVIEW_REQUIRED"
        ?"Al solicitar la corrección se abrirá una conciliación. No se modificarán fichajes, hojas ni movimientos protegidos."
        :"La operación definitiva volverá a validar permisos, fechas y movimientos antes de aplicar cualquier cambio."}
     </p>
   </section>}
 </form></LocalizedClient>;
}
