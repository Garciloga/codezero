"use client";
import {useState} from "react";
import ui from "./contracts.module.css";

type BoundaryImpact={
 status:string;
 direction?:"EARLIER_HIRE_DATE"|"LATER_HIRE_DATE";
 affectedDateRange?:{from:string;to:string};
 ledger?:{
  recordCount:number;groupCount:number;truncated:boolean;
  groups:Array<{policyId:string;bucketId:string;transactionType:string;
    recordCount:number;netUnits:number;absoluteUnits:number}>;
 };
 buckets?:{recordCount:number;truncated:boolean;
  items:Array<{policyId:string;bucketId:string;effectiveFrom:string;expiresAt:string|null}>};
 leaveRequestsByStatus?:Array<{status:string;requests:number;firstStart:string;lastEnd:string}>;
 attendance?:{sessionCount:number;timecardCount:number;acceptedPunchCount:number;
  dayCount:number;truncated:boolean;
  days:Array<{date:string;sessions:number;timecards:number;workedMinutes:number;
    approvedCards:number;lockedCards:number}>};
 closure?:{
   status:string;
   actions?:Array<{actionCode:string;status:string;proposalCount?:number;postedCount?:number}>;
   issues?:Array<{code:string;actionCode?:string;proposalCount?:number;postedCount?:number;days?:number;count?:number}>;
   signedDocumentCount?:number;workDaysBeforeNewStart?:number;
   autoFinalizationAllowed?:boolean;legalCertificationProvided?:boolean;
 };
 automaticPostingAllowed?:boolean;
 requiresPolicyAndLegalReview?:boolean;
};
const fmt=(n:number|undefined)=>Number(n??0).toLocaleString("es-MX",{maximumFractionDigits:4});
type ActionReview={evidence_id:string;action_code:string;decision:string};
export function ContractBoundaryImpact({
 organizationId,employeeUserId,contractId,caseId,evidenceId,reviews,endpoint,mayDocumentException
}:{
 organizationId:string;employeeUserId:string;contractId:string;caseId:string;
 evidenceId:string|null;reviews:ActionReview[];endpoint:string;
 mayDocumentException:boolean;
}){
 const [value,setValue]=useState<BoundaryImpact|null>(null);
 const [loading,setLoading]=useState(false);
 const [error,setError]=useState("");
 const reviewed=(code:string)=>!!evidenceId&&reviews.find(
   r=>r.evidence_id===evidenceId&&r.action_code===code)?.decision==="ADJUSTMENT_REQUIRED";
 const leaveOptions=Array.from(new Set([
   ...(value?.ledger?.groups??[]).map(x=>x.bucketId),
   ...(value?.buckets?.items??[]).map(x=>x.bucketId)
 ]));

 async function inspect(){
   setLoading(true);setError("");setValue(null);
   try{
     const uri=new URL("/api/hr/employee-contracts/boundary",window.location.origin);
     for(const [key,v] of Object.entries({organizationId,employeeUserId,contractId,caseId}))
       uri.searchParams.set(key,v);
     const res=await fetch(uri.toString(),{credentials:"same-origin",cache:"no-store"});
     const report=await res.json() as BoundaryImpact;
     if(!res.ok||report.status!=="PREVIEW_ONLY")throw Error("BOUNDARY_UNAVAILABLE");
     setValue(report);
   }catch{
     setError("No fue posible cargar el inventario. El contrato y los movimientos permanecen intactos.");
   }finally{setLoading(false);}
 }
 return <div className={ui.impactPanel}>
   <button type="button" className="btn secondary" disabled={loading} onClick={inspect}>
     {loading?"Analizando fechas…":"Consultar movimientos en el tramo afectado"}
   </button>
   {error&&<p role="alert" className={ui.impactError}>{error}</p>}
   {value&&<section aria-live="polite">
     <h4>Inventario histórico del tramo {value.affectedDateRange?.from} al {value.affectedDateRange?.to}</h4>
     <p className={ui.muted}>{value.direction==="EARLIER_HIRE_DATE"
       ?"La propuesta adelanta el ingreso y amplía el periodo contractual."
       :"La propuesta retrasa el ingreso y acorta el periodo contractual."}</p>
     <div className={ui.impactGrid}>
       <div className={ui.impactItem}><span>Movimientos de vacaciones</span>
         <strong>{fmt(value.ledger?.recordCount)}</strong></div>
       <div className={ui.impactItem}><span>Bolsas con alta o vencimiento en el tramo</span>
         <strong>{fmt(value.buckets?.recordCount)}</strong></div>
       <div className={ui.impactItem}><span>Jornadas registradas</span>
         <strong>{fmt(value.attendance?.sessionCount)}</strong></div>
       <div className={ui.impactItem}><span>Fichajes originales aceptados</span>
         <strong>{fmt(value.attendance?.acceptedPunchCount)}</strong></div>
       <div className={ui.impactItem}><span>Hojas de asistencia calculadas</span>
         <strong>{fmt(value.attendance?.timecardCount)}</strong></div>
       <div className={ui.impactItem}><span>Días con evidencia de asistencia</span>
         <strong>{fmt(value.attendance?.dayCount)}</strong></div>
     </div>
     {(value.ledger?.groups?.length??0)>0&&<details className={ui.details}>
       <summary>Desglose del libro de vacaciones por bolsa y tipo</summary>
       <ul className={ui.audit}>{value.ledger?.groups.map((g,i)=><li key={g.bucketId+g.transactionType+i}>
         <strong>{g.transactionType}</strong> · {fmt(g.netUnits)} unidades netas
         <p className={ui.muted}>Bolsa {g.bucketId.slice(0,8)} · Política {g.policyId.slice(0,8)}
           {" · "+fmt(g.recordCount)+" movimientos · "+fmt(g.absoluteUnits)+" unidades absolutas"}
         </p>
       </li>)}</ul>
       {value.ledger?.truncated&&<p className={ui.impactError}>El detalle supera 100 grupos;
         el recuento total es completo. Se necesita revisar la totalidad antes de ajustar.</p>}
     </details>}
     {(value.leaveRequestsByStatus?.length??0)>0&&<details className={ui.details}>
       <summary>Solicitudes de ausencia coincidentes</summary>
       <ul className={ui.audit}>{value.leaveRequestsByStatus?.map(x=>
         <li key={x.status}>{x.status}: {fmt(x.requests)} solicitudes
           <p className={ui.muted}>Entre {x.firstStart} y {x.lastEnd}</p>
         </li>)}</ul>
     </details>}
     {(value.attendance?.days?.length??0)>0&&<details className={ui.details}>
       <summary>Asistencia por día, con horas calculadas</summary>
       <ul className={ui.audit}>{value.attendance?.days.map(d=><li key={d.date}>
         <strong>{d.date}</strong> · {fmt(d.workedMinutes)} minutos calculados
         <p className={ui.muted}>{fmt(d.sessions)} jornadas · {fmt(d.timecards)} tarjetas
           {" · "+fmt(d.approvedCards)+" aprobadas · "+fmt(d.lockedCards)+" cerradas"}
         </p>
       </li>)}</ul>
       {value.attendance?.truncated&&<p className={ui.impactError}>
         Se muestran los primeros 90 días con evidencia; el recuento total es completo.
       </p>}
     </details>}
     {value.closure&&<details className={ui.details} open>
       <summary>Estado de conciliación y requisitos de cierre</summary>
       <p className={ui.muted}>Evaluación:
         <strong> {value.closure.status==="READY_FOR_SAFE_RETRY"
           ?"Se puede reintentar la ruta segura"
           :"Hay pendientes de revisión o de aplicación"}</strong>.
         Esta evaluación no certifica el cumplimiento legal y no modifica la fecha de ingreso.</p>
       {(value.closure.actions?.length??0)>0&&
         <ul className={ui.audit}>{value.closure.actions?.map(a=>
           <li key={a.actionCode}>
             <strong>{a.actionCode.replaceAll("_"," ")}</strong>
             {" · "+({
               PENDING_REVIEW:"Pendiente de revisión",
               PENDING_APPLICATION:"Pendiente de contabilización",
               REVIEWED_AND_POSTED:"Revisado y aplicado",
               REVIEWED:"Revisado"
             } as Record<string,string>)[a.status]}
             {a.proposalCount!==undefined&&<p className={ui.muted}>
               Propuestas: {fmt(a.proposalCount)} · Aplicadas: {fmt(a.postedCount)}
             </p>}
           </li>)}</ul>}
       {(value.closure.issues?.length??0)>0&&
         <ul className={ui.audit}>{value.closure.issues?.map((issue,i)=>
           <li key={issue.code+i}>
             <strong>{({
               REVIEW_PENDING:"Falta revisar el hallazgo",
               UNPOSTED_PROPOSALS:"Existen propuestas pendientes de aplicación",
               CONTRACT_DOCUMENTS_REQUIRE_LEGAL_REVIEW:"Requiere revisar documentos laborales originales",
               RECORDED_WORK_BEFORE_NEW_HIRE_DATE:"Existen jornadas anteriores a la fecha de ingreso propuesta",
               SAFE_DATE_CHANGE_BLOCKED:"La corrección automática sigue bloqueada por evidencia histórica",
               CAPTURE_DIAGNOSIS:"Falta capturar el diagnóstico"
             } as Record<string,string>)[issue.code]??issue.code}</strong>
             {issue.actionCode&&<p className={ui.muted}>
               {issue.actionCode.replaceAll("_"," ")}
             </p>}
             {issue.days!==undefined&&<p className={ui.muted}>
               Días con trabajo registrado: {fmt(issue.days)}
             </p>}
           </li>)}</ul>}
       {mayDocumentException&&evidenceId&&
         value.closure.status==="REVIEW_REQUIRED"&&
         (value.closure.actions??[]).every(a=>
           a.status!=="PENDING_REVIEW"&&a.status!=="PENDING_APPLICATION")&&
         (value.closure.issues??[]).some(issue=>[
           "SAFE_DATE_CHANGE_BLOCKED","RECORDED_WORK_BEFORE_NEW_HIRE_DATE",
           "CONTRACT_DOCUMENTS_REQUIRE_LEGAL_REVIEW"
         ].includes(issue.code))&&
         <details className={ui.details}>
           <summary>Cerrar por excepción documentada sin cambiar la fecha original</summary>
           <p className={ui.muted}>Solo el propietario independiente puede registrar
             esta decisión. Se conservarán la fecha de ingreso actual y todos los
             movimientos y documentos. No es una corrección aplicada ni una
             certificación de cumplimiento laboral.</p>
           <form method="post" action={endpoint}>
             <input type="hidden" name="action" value="document_exception"/>
             <input type="hidden" name="employee_user_id" value={employeeUserId}/>
             <input type="hidden" name="contract_id" value={contractId}/>
             <input type="hidden" name="case_id" value={caseId}/>
             <input type="hidden" name="evidence_id" value={evidenceId}/>
             <label>Justificación de la excepción (30–1000 caracteres)
               <textarea name="exception_note" minLength={30} maxLength={1000} rows={4}
                 required placeholder="Detalla las revisiones, conflictos históricos
                   y por qué debe conservarse la fecha original"/>
             </label>
             <label><input type="checkbox" name="confirm_preserve_original" required/>
               Confirmo que se conserva la fecha original, que no se modificarán
               fichajes, firmas, documentos ni saldos históricos y que esta
               decisión no equivale a una certificación legal.</label>
             <button className="btn secondary" type="submit">
               Registrar excepción administrativa definitiva
             </button>
           </form>
         </details>}
       <p className={ui.muted}>Los fichajes, saldos históricos, firmas y documentos
         permanecen intactos. El cierre exige la revisión legal y las comprobaciones
         pendientes; no se realizará automáticamente.</p>
     </details>}
     <p className={ui.muted}><strong>Solo diagnóstico.</strong> No se han concedido,
       descontado ni trasladado días u horas. Cualquier compensación requiere contrastar
       la política, la legislación aplicable y los movimientos existentes.</p>
     {evidenceId&&(reviewed("REVIEW_LEAVE_LEDGER_COMPENSATION")||
       reviewed("REVIEW_ATTENDANCE_ADJUSTMENTS"))&&
       <section aria-label="Propuestas de compensación sin aplicación">
         <h4>Preparar propuesta documentada de compensación</h4>
         <p className={ui.muted}>Indica una diferencia con signo positivo o negativo, basada
           en el contrato y la política. Guardar la propuesta no aplica movimientos al saldo,
           no altera fichajes y no modifica ningún periodo firmado.</p>
         {reviewed("REVIEW_LEAVE_LEDGER_COMPENSATION")&&
           <details className={ui.details}>
             <summary>Proponer corrección de días u horas de Time Off</summary>
             {leaveOptions.length===0?<p className={ui.muted}>No hay bolsas vinculadas al
               tramo afectado. Primero revisa y registra la evidencia correspondiente.</p>:
               <form action={endpoint} method="post">
                 <input type="hidden" name="action" value="propose_adjustment"/>
                 <input type="hidden" name="employee_user_id" value={employeeUserId}/>
                 <input type="hidden" name="contract_id" value={contractId}/>
                 <input type="hidden" name="case_id" value={caseId}/>
                 <input type="hidden" name="evidence_id" value={evidenceId}/>
                 <input type="hidden" name="compensation_kind" value="LEAVE_BALANCE"/>
                 <label>Bolsa afectada
                   <select name="leave_bucket_id" required defaultValue="">
                     <option value="" disabled>Selecciona la bolsa histórica</option>
                     {leaveOptions.map(bucket=><option key={bucket} value={bucket}>
                       Bolsa {bucket.slice(0,8)}
                     </option>)}
                   </select>
                 </label>
                 <label>Diferencia propuesta, con signo (máximo 366 unidades)
                   <input name="delta_units" type="number" step="0.0001" min="-366" max="366"
                     placeholder="Ej. +1.5 o -0.5" required/>
                 </label>
                 <label>Justificación de la diferencia (10–500 caracteres)
                   <textarea name="compensation_reason" minLength={10} maxLength={500}
                     rows={3} placeholder="Documenta la política, periodo y cálculo"
                     required/>
                 </label>
                 <button className="btn secondary" type="submit">Guardar propuesta, sin contabilizar</button>
               </form>}
           </details>}
         {reviewed("REVIEW_ATTENDANCE_ADJUSTMENTS")&&
           <details className={ui.details}>
             <summary>Proponer corrección de minutos de Time Tracking</summary>
             <form action={endpoint} method="post">
               <input type="hidden" name="action" value="propose_adjustment"/>
               <input type="hidden" name="employee_user_id" value={employeeUserId}/>
               <input type="hidden" name="contract_id" value={contractId}/>
               <input type="hidden" name="case_id" value={caseId}/>
               <input type="hidden" name="evidence_id" value={evidenceId}/>
               <input type="hidden" name="compensation_kind" value="ATTENDANCE_MINUTES"/>
               <label>Día con asistencia existente en el tramo afectado
                 <input type="date" name="attendance_date" required
                   min={value.affectedDateRange?.from} max={value.affectedDateRange?.to}/>
               </label>
               <label>Diferencia en minutos, con signo (máximo 1440)
                 <input type="number" name="delta_minutes" step="1" min="-1440"
                   max="1440" placeholder="Ej. -30 o +60" required/>
               </label>
               <label>Justificación de la diferencia (10–500 caracteres)
                 <textarea name="compensation_reason" minLength={10} maxLength={500}
                   rows={3} placeholder="Explica la jornada, la evidencia y los minutos"
                   required/>
               </label>
               <button className="btn secondary" type="submit">Guardar propuesta, sin alterar fichajes</button>
             </form>
           </details>}
       </section>}

   </section>}
 </div>;
}
