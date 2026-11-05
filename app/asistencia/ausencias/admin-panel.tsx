"use client";
import {useCallback,useEffect,useState} from "react";
import s from "./leave.module.css";
import {LeavePayrollPackets} from "./payroll-packets";

type Employee={id:string;display_name:string;employee_number:string;hired_on:string|null};
type Policy={id:string;name:string;category:string;jurisdiction_code:string};
type Assignment={id:string;employee_id:string;policy_id:string;effective_from:string;effective_to:string|null};
type AccrualResult={scanned:number;granted:number;nextCursor:string|null};
type ReconciliationShift={id:string;employee_name:string;start_utc:string;end_utc:string};
type ReconciliationReceipt={id:string;state:string;replayed:boolean;scheduledMinutes?:number;
 approvedLeaveMinutes?:number;presenceMinutes?:number;uncoveredMinutes?:number};
type ReconciliationHistory={id:string;state:string;created_at:string;capture_sequence:number;
 approved_leave_minutes:number;presence_minutes:number;uncovered_minutes:number;has_overlap:boolean;
 hrReview?:{id:string;decision:"VALIDATE_EVIDENCE"|"RETURN_FOR_CORRECTION";reason:string;created_at:string}|null};
type PayrollHandoff={id:string;employeeId:string;shiftId:string;createdAt:string;
 evidenceHash:string;approvedLeaveMinutes:number;presenceMinutes:number;
 handoffStatus:"READY_FOR_MANUAL_MAPPING"|"SUPERSEDED"|"STALE_SOURCE"|"PAYROLL_PERIOD_LOCKED"};
const HANDOFF_STATUS:Record<string,string>={
 READY_FOR_MANUAL_MAPPING:"Preparado para validación manual de nómina",
 SUPERSEDED:"Reemplazado por otra conciliación",
 STALE_SOURCE:"Fichajes modificados: requiere nuevo comprobante",
 PAYROLL_PERIOD_LOCKED:"Periodo de nómina cerrado"
};

async function request<T>(url:string,body?:object):Promise<T>{
 const r=await fetch(url,{method:body?"POST":"GET",credentials:"same-origin",cache:"no-store",
  headers:body?{"Content-Type":"application/json"}:undefined,body:body?JSON.stringify(body):undefined});
 const d=await r.json().catch(()=>({}));
 if(!r.ok)throw new Error(d.error||"No fue posible completar la operación");
 return d as T;
}

export function LeaveAdminPanel({organizationId}:{organizationId:string}){
 const [employees,setEmployees]=useState<Employee[]>([]);
 const [policies,setPolicies]=useState<Policy[]>([]);
 const [assignments,setAssignments]=useState<Assignment[]>([]);
 const [employee,setEmployee]=useState("");
 const [policy,setPolicy]=useState("");
 const [effectiveFrom,setEffectiveFrom]=useState(new Date().toISOString().slice(0,10));
 const [effectiveTo,setEffectiveTo]=useState("");
 const [isRunning,setIsRunning]=useState(false);
 const [feedback,setFeedback]=useState("");
 const [cursor,setCursor]=useState<string|null>(null);
 const [accumulated,setAccumulated]=useState(0);
 const [reconcileShifts,setReconcileShifts]=useState<ReconciliationShift[]>([]);
 const [selectedShift,setSelectedShift]=useState("");
 const [reconcileHistory,setReconcileHistory]=useState<ReconciliationHistory[]>([]);
 const [payrollHandoffs,setPayrollHandoffs]=useState<PayrollHandoff[]>([]);
 const loadAll=useCallback(async()=>{
  try {
   const [e,p,shifts,handoffs]=await Promise.all([
    request<{employees:Employee[]}>("/api/v1/leave/employees?organizationId="+organizationId),
    request<{policies:Policy[]}>("/api/v1/leave/policies?organizationId="+organizationId+"&catalog=all"),
    request<{shifts:ReconciliationShift[]}>("/api/v1/leave/reconciliation/shifts?organizationId="+organizationId),
    request<{candidates:PayrollHandoff[]}>("/api/v1/leave/payroll/handoff?organizationId="+organizationId)
   ]);
   setEmployees(e.employees);setPolicies(p.policies);setReconcileShifts(shifts.shifts);
   setPayrollHandoffs(handoffs.candidates);
   setSelectedShift(current=>shifts.shifts.some(x=>x.id===current)?current:shifts.shifts[0]?.id??"");
   setEmployee(current=>e.employees.some(x=>x.id===current)?current:e.employees[0]?.id??"");
   setPolicy(current=>p.policies.some(x=>x.id===current)?current:p.policies[0]?.id??"");
  } catch(e){setFeedback((e as Error).message);}
 },[organizationId]);
 const loadAssignments=useCallback(async(id:string)=>{
  if(!id){setAssignments([]);return;}
  try {
   const a=await request<{assignments:Assignment[]}>("/api/v1/leave/assignments?organizationId="+organizationId+
    "&employeeId="+encodeURIComponent(id));
   setAssignments(a.assignments);
  }catch(e){setFeedback((e as Error).message);}
 },[organizationId]);
 useEffect(()=>{void loadAll();},[loadAll]);
 useEffect(()=>{void loadAssignments(employee);},[employee,loadAssignments]);
 const loadHistory=useCallback(async(shiftId:string)=>{
  if(!shiftId){setReconcileHistory([]);return;}
  try{
   const x=await request<{history:ReconciliationHistory[]}>(
    "/api/v1/leave/reconciliation/capture?organizationId="+organizationId+"&shiftId="+shiftId);
   setReconcileHistory(x.history);
  }catch(e){setFeedback((e as Error).message);}
 },[organizationId]);
 useEffect(()=>{void loadHistory(selectedShift);},[selectedShift,loadHistory]);
 const loadHandoffs=useCallback(async()=>{
  try{
   const result=await request<{candidates:PayrollHandoff[]}>(
    "/api/v1/leave/payroll/handoff?organizationId="+organizationId);
   setPayrollHandoffs(result.candidates);
  }catch(e){setFeedback((e as Error).message);}
 },[organizationId]);
 const save=async()=>{
  setIsRunning(true);setFeedback("");
  try {
   await request("/api/v1/leave/assignments",{
    organizationId,employeeId:employee,policyId:policy,effectiveFrom,
    effectiveTo:effectiveTo||null
   });
   setFeedback("Política asignada y registrada en auditoría.");
   await loadAssignments(employee);
  }catch(e){setFeedback((e as Error).message);}finally{setIsRunning(false);}
 };
 const end=async(id:string)=>{
  const date=window.prompt("Fecha final del derecho (AAAA-MM-DD):",new Date().toISOString().slice(0,10));
  if(!date)return;
  setIsRunning(true);setFeedback("");
  try {
   await request("/api/v1/leave/assignments/"+id+"/end",{organizationId,effectiveTo:date});
   setFeedback("Asignación finalizada; historial conservado.");
   await loadAssignments(employee);
  }catch(e){setFeedback((e as Error).message);}finally{setIsRunning(false);}
 };
 const run=async(resume:boolean)=>{
  setIsRunning(true);setFeedback("");
  try {
   const r=await request<{result:AccrualResult}>("/api/v1/leave/accrual/run",{
    organizationId,limit:100,afterAssignment:resume?cursor:null
   });
   const total=(resume?accumulated:0)+r.result.granted;
   setAccumulated(total);setCursor(r.result.nextCursor);
   setFeedback("Devengos LFT: "+r.result.granted+" concedidos en este lote; "+
    total+" en la ejecución actual. "+(r.result.nextCursor?"Quedan empleados por revisar.":"Revisión de este grupo terminada."));
  }catch(e){setFeedback((e as Error).message);}finally{setIsRunning(false);}
 };
 const review=async(id:string,decision:"VALIDATE_EVIDENCE"|"RETURN_FOR_CORRECTION")=>{
  const reason=window.prompt(decision==="VALIDATE_EVIDENCE"
   ?"Describe la revisión de los fichajes y permisos (mínimo 6 caracteres):"
   :"Motivo de devolución y lo que se debe corregir (mínimo 6 caracteres):");
  if(!reason||reason.trim().length<6)return;
  setIsRunning(true);setFeedback("");
  try{
   const result=await request<{result:{decision:string;handoffDraftId?:string|null}}>("/api/v1/leave/reconciliation/review",{
    organizationId,reconciliationId:id,decision,reason:reason.trim(),idempotencyKey:crypto.randomUUID()
   });
   setFeedback(result.result.handoffDraftId
    ?"Evidencia validada y preparada para mapeo manual en nómina. No se generaron pagos."
    :"Conciliación devuelta para corrección; no se generó ningún borrador de nómina.");
   await Promise.all([loadHistory(selectedShift),loadHandoffs()]);
  }catch(e){setFeedback((e as Error).message);}finally{setIsRunning(false);}
 };
 const capture=async()=>{
  if(!selectedShift)return;
  setIsRunning(true);setFeedback("");
  try{
   const x=await request<{receipt:ReconciliationReceipt}>("/api/v1/leave/reconciliation/capture",{
    organizationId,shiftId:selectedShift
   });
   setFeedback(x.receipt.replayed
    ?"El comprobante ya existía y no se duplicó."
    :"Se guardó una conciliación inmutable: "+x.receipt.state+
      ". No se aplicaron cambios de nómina.");
   await Promise.all([loadHistory(selectedShift),loadHandoffs()]);
  }catch(e){setFeedback((e as Error).message);}finally{setIsRunning(false);}
 };
 return <section className={s.panel} aria-label="Administración de Time Off">
  <p className={s.eyebrow}>ADMINISTRACIÓN · RECURSOS HUMANOS</p>
  <h2>Políticas y devengos</h2>
  <p className={s.muted}>Controla individualmente a quién corresponde cada política. Los saldos solo se generan a través del libro mayor.</p>
  <div className={s.form}>
   <div className={s.two}>
    <label>Empleado<select value={employee} onChange={e=>setEmployee(e.target.value)}>
     {employees.length===0&&<option value="">Sin empleados</option>}
     {employees.map(e=><option key={e.id} value={e.id}>{e.display_name} ({e.employee_number})</option>)}
    </select></label>
    <label>Política<select value={policy} onChange={e=>setPolicy(e.target.value)}>
     {policies.length===0&&<option value="">Sin políticas</option>}
     {policies.map(p=><option key={p.id} value={p.id}>{p.name} · {p.jurisdiction_code}</option>)}
    </select></label>
   </div>
   <div className={s.two}>
    <label>Inicio de asignación<input type="date" value={effectiveFrom} onChange={e=>setEffectiveFrom(e.target.value)} /></label>
    <label>Fin de asignación (opcional)<input type="date" min={effectiveFrom} value={effectiveTo} onChange={e=>setEffectiveTo(e.target.value)} /></label>
   </div>
   <button className={s.primary} type="button" disabled={isRunning||!employee||!policy||!effectiveFrom} onClick={()=>void save()}>
    Asignar política
   </button>
  </div>
  <div className={s.requestList} style={{marginTop:20}}>
   {assignments.length===0?<p className={s.muted}>Sin asignaciones registradas para este empleado.</p>:(
    assignments.map(a=><article className={s.request} key={a.id}>
     <div><strong>{policies.find(p=>p.id===a.policy_id)?.name??"Política"}</strong>
      <p>{a.effective_from} — {a.effective_to??"Vigente sin fecha final"}</p></div>
     <button type="button" disabled={isRunning||!!a.effective_to}
      className={s.secondaryButton} onClick={()=>void end(a.id)}>Finalizar</button>
    </article>)
   )}
  </div>
  <div className={s.preview} style={{marginTop:22}}>
   <h2>Devengo de aniversario · México</h2>
   <p className={s.muted}>Ejecución manual para vacaciones LFT de trabajadores con política asignada. Permite recuperar aniversarios de los últimos 30 días sin duplicar derechos; periodos históricos anteriores requieren revisión. No activa cobros, nómina ni tareas automáticas.</p>
   <div className={s.actions}>
    <button type="button" disabled={isRunning} onClick={()=>void run(false)}>Revisar y devengar</button>
    {cursor&&<button type="button" disabled={isRunning} onClick={()=>void run(true)}>Continuar siguiente lote</button>}
   </div>
  </div>
  <div className={s.preview} style={{marginTop:22}}>
   <h2>Conciliación de asistencia · Permisos parciales</h2>
   <p className={s.muted}>Registra evidencia inmutable de turnos terminados con ausencias aprobadas. Los periodos sin cobertura y las sesiones solapadas quedan para revisión; no modifica fichajes ni autoriza pagos.</p>
   <div className={s.form}>
    <label>Turno con permiso parcial
     <select value={selectedShift} onChange={e=>setSelectedShift(e.target.value)}>
      {reconcileShifts.length===0&&<option value="">Sin turnos pendientes de conciliar</option>}
      {reconcileShifts.map(x=><option key={x.id} value={x.id}>
       {x.employee_name} · {new Date(x.start_utc).toLocaleDateString("es-MX")}
      </option>)}
     </select>
    </label>
    <button type="button" className={s.primary} disabled={isRunning||!selectedShift||
      new Date(reconcileShifts.find(x=>x.id===selectedShift)?.end_utc??0)>new Date()}
      onClick={()=>void capture()}>Generar comprobante de conciliación</button>
   </div>
   <div className={s.requestList} style={{marginTop:16}}>
    {reconcileHistory.length===0?<p className={s.muted}>Aún no hay comprobantes para este turno.</p>
      :reconcileHistory.slice(0,8).map((x,i)=><article className={s.request} key={x.id}>
        <div><strong>{x.state==="COVERED"?"Cobertura documentada":"Revisión requerida"}</strong>
         <p>{new Date(x.created_at).toLocaleString("es-MX")} · Ausencia: {x.approved_leave_minutes} min · Presencia: {x.presence_minutes} min</p>
         {x.uncovered_minutes>0&&<p>Sin cobertura: {x.uncovered_minutes} min</p>}
         {x.has_overlap&&<p>Hay sesiones superpuestas que requieren revisión.</p>}
         {x.hrReview&&<p>Decisión registrada: {x.hrReview.decision==="VALIDATE_EVIDENCE"?"Evidencia validada":"Devuelta para corregir"} · {x.hrReview.reason}</p>}
        </div>
        <div className={s.actions}>
         <span className={s.tag}>{x.state}</span>
         {i===0&&!x.hrReview&&<button type="button" disabled={isRunning}
          onClick={()=>void review(x.id,x.state==="COVERED"?"VALIDATE_EVIDENCE":"RETURN_FOR_CORRECTION")}>
          {x.state==="COVERED"?"Validar evidencia":"Devolver para corrección"}
         </button>}
        </div>
       </article>)}
   </div>
  </div>
  <div className={s.preview} style={{marginTop:22}}>
   <h2>Preparación de nómina · Solo borradores</h2>
   <p className={s.muted}>Se muestran únicamente minutos de presencia y ausencia de comprobantes validados. No son horas pagables, no contienen sueldos y no pueden causar ajustes automáticos.</p>
   <div className={s.requestList}>
    {payrollHandoffs.length===0?<p className={s.muted}>Sin registros preparados para revisión.</p>:
     payrollHandoffs.slice(0,20).map(x=><article className={s.request} key={x.id}>
      <div>
       <strong>{HANDOFF_STATUS[x.handoffStatus]??x.handoffStatus}</strong>
       <p>{new Date(x.createdAt).toLocaleString("es-MX")} · Ausencia autorizada: {x.approvedLeaveMinutes} min · Presencia registrada: {x.presenceMinutes} min</p>
       <p>Huella del comprobante: {x.evidenceHash.slice(0,12)}… · Nómina pendiente de revisión independiente</p>
      </div>
      <span className={s.tag}>{x.handoffStatus==="READY_FOR_MANUAL_MAPPING"?"Borrador":"Bloqueado"}</span>
     </article>)
    }
   </div>
  </div>
  <LeavePayrollPackets organizationId={organizationId}/>
  {feedback&&<p className={s.notice} role="status" style={{marginTop:16}}>{feedback}</p>}
 </section>;
}
