"use client";
import LocalizedClient from "../../components/localization/client";
import {useLanguage} from "../../components/localization/provider";
import {useCallback,useEffect,useState} from "react";
import s from "./leave.module.css";
import g from "./guided-management.module.css";
import {LeaveManagerReassignment} from "./manager-reassignment";
import {LeaveHolidayCalendars} from "./holiday-calendars";
import {LeaveShiftChangeReview} from "./shift-change-review";
import { Button, DatePicker, Select } from "../../ui";

type Employee={id:string;display_name:string;employee_number:string;hired_on:string|null};
type Policy={id:string;name:string;category:string;jurisdiction_code:string};
type Assignment={id:string;employee_id:string;policy_id:string;effective_from:string;effective_to:string|null};
type AccrualResult={scanned:number;planned:number;granted:number;unchanged:number;errors:string[];nextCursor:string|null};
type ReconciliationShift={id:string;employee_name:string;start_utc:string;end_utc:string};
type ReconciliationReceipt={id:string;state:string;replayed:boolean;scheduledMinutes?:number;
 approvedLeaveMinutes?:number;presenceMinutes?:number;uncoveredMinutes?:number};
type ReconciliationHistory={id:string;state:string;created_at:string;capture_sequence:number;
 approved_leave_minutes:number;presence_minutes:number;uncovered_minutes:number;has_overlap:boolean;
 hrReview?:{id:string;decision:"VALIDATE_EVIDENCE"|"RETURN_FOR_CORRECTION";reason:string;created_at:string}|null};
async function request<T>(url:string,body?:object):Promise<T>{
 const r=await fetch(url,{method:body?"POST":"GET",credentials:"same-origin",cache:"no-store",
  headers:body?{"Content-Type":"application/json"}:undefined,body:body?JSON.stringify(body):undefined});
 const d=await r.json().catch(()=>({}));
 if(!r.ok)throw new Error(d.error||"No fue posible completar la operación");
 return d as T;
}

export function LeaveAdminPanel({organizationId,mode="policies",task}:{organizationId:string;mode?:"policies"|"operations";task?:"assignments"|"accrual"|"reconciliation"|"holidays"|"shifts"|"reassignment"}){
  const {t: translated} = useLanguage();
 const [employees,setEmployees]=useState<Employee[]>([]);
 const [policies,setPolicies]=useState<Policy[]>([]);
 const [assignments,setAssignments]=useState<Assignment[]>([]);
 const [employee,setEmployee]=useState("");
 const [policy,setPolicy]=useState("");
 const [effectiveFrom,setEffectiveFrom]=useState("");
 useEffect(()=>{const d=new Date();setEffectiveFrom(`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`);},[]);
 const [effectiveTo,setEffectiveTo]=useState("");
 const [isRunning,setIsRunning]=useState(false);
 const [feedback,setFeedback]=useState("");
 const [cursor,setCursor]=useState<string|null>(null);
 const [accumulated,setAccumulated]=useState(0);
 const [reconcileShifts,setReconcileShifts]=useState<ReconciliationShift[]>([]);
 const [selectedShift,setSelectedShift]=useState("");
 const [reconcileHistory,setReconcileHistory]=useState<ReconciliationHistory[]>([]);
 const loadAll=useCallback(async()=>{
  try {
   const [e,p,shifts]=await Promise.all([
    mode==="policies"?request<{employees:Employee[]}>("/api/v1/leave/employees?organizationId="+organizationId)
      :Promise.resolve({employees:[] as Employee[]}),
    mode==="policies"?request<{policies:Policy[]}>("/api/v1/leave/policies?organizationId="+organizationId+"&catalog=all")
      :Promise.resolve({policies:[] as Policy[]}),
    mode==="operations"&&(!task||task==="reconciliation")?request<{shifts:ReconciliationShift[]}>("/api/v1/leave/reconciliation/shifts?organizationId="+organizationId)
      :Promise.resolve({shifts:[] as ReconciliationShift[]})
   ]);
   setEmployees(e.employees);setPolicies(p.policies);setReconcileShifts(shifts.shifts);
   setSelectedShift(current=>shifts.shifts.some(x=>x.id===current)?current:shifts.shifts[0]?.id??"");
   setEmployee(current=>e.employees.some(x=>x.id===current)?current:e.employees[0]?.id??"");
   setPolicy(current=>p.policies.some(x=>x.id===current)?current:p.policies[0]?.id??"");
  } catch(e){setFeedback((e as Error).message);}
 },[organizationId,mode,task]);
 const loadAssignments=useCallback(async(id:string)=>{
  if(!id){setAssignments([]);return;}
  try {
   const a=await request<{assignments:Assignment[]}>("/api/v1/leave/assignments?organizationId="+organizationId+
    "&employeeId="+encodeURIComponent(id));
   setAssignments(a.assignments);
  }catch(e){setFeedback((e as Error).message);}
 },[organizationId]);
 useEffect(()=>{void loadAll();},[loadAll]);
 useEffect(()=>{const onChange=()=>{void loadAll();};window.addEventListener("leave:policies-updated",onChange);return ()=>window.removeEventListener("leave:policies-updated",onChange);},[loadAll]);
 useEffect(()=>{if(mode==="policies")void loadAssignments(employee);},[employee,loadAssignments,mode]);
 const loadHistory=useCallback(async(shiftId:string)=>{
  if(!shiftId){setReconcileHistory([]);return;}
  try{
   const x=await request<{history:ReconciliationHistory[]}>(
    "/api/v1/leave/reconciliation/capture?organizationId="+organizationId+"&shiftId="+shiftId);
   setReconcileHistory(x.history);
  }catch(e){setFeedback((e as Error).message);}
 },[organizationId]);
 useEffect(()=>{if(mode==="operations"&&(!task||task==="reconciliation"))void loadHistory(selectedShift);},[selectedShift,loadHistory,mode,task]);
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
  const date=window.prompt(translated("Fecha final del derecho (AAAA-MM-DD):"),new Date().toISOString().slice(0,10));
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
   const r=await request<{result:AccrualResult}>("/api/v1/leave/accrual/custom",{
    organizationId,limit:100,afterAssignment:resume?cursor:null
   });
   const total=(resume?accumulated:0)+r.result.granted;
   setAccumulated(total);setCursor(r.result.nextCursor);
   setFeedback("Devengos según las políticas de cada empresa: "+r.result.granted+
    " créditos contabilizados en este lote; "+total+" durante esta revisión. "+
    (r.result.errors.length ? r.result.errors.length+" errores pendientes de revisión. " : "")+
    (r.result.nextCursor?"Quedan asignaciones por revisar.":"Lote finalizado."));
  }catch(e){setFeedback((e as Error).message);}finally{setIsRunning(false);}
 };
 const review=async(id:string,decision:"VALIDATE_EVIDENCE"|"RETURN_FOR_CORRECTION")=>{
  const reason=window.prompt(translated(decision==="VALIDATE_EVIDENCE"
   ?"Describe la revisión de los fichajes y permisos (mínimo 6 caracteres):"
   :"Motivo de devolución y lo que se debe corregir (mínimo 6 caracteres):"));
  if(!reason||reason.trim().length<6)return;
  setIsRunning(true);setFeedback("");
  try{
   await request<{result:{decision:string;decisionId:string}}>("/api/v1/leave/reconciliation/review",{
    organizationId,reconciliationId:id,decision,reason:reason.trim(),idempotencyKey:crypto.randomUUID()
   });
   setFeedback(decision==="VALIDATE_EVIDENCE"
    ?"Evidencia de asistencia validada por RR. HH.; no se modificaron fichajes ni saldos."
    :"Conciliación devuelta para corrección; el historial permanece disponible.");
   await loadHistory(selectedShift);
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
      ". No se alteraron los fichajes.");
   await loadHistory(selectedShift);
  }catch(e){setFeedback((e as Error).message);}finally{setIsRunning(false);}
 };
 return <LocalizedClient><div className={s.workspace} data-leave-admin-mode={mode} data-guided-task={task} aria-label="Administración de Time Off">
  {mode==="policies"&&<section id="leave-assignments" className={s.panel}>
  <div hidden={task==="accrual"} className={g.editorView}>
  <p className={s.eyebrow}>ADMINISTRACIÓN · RECURSOS HUMANOS</p>
  <h2>Asignar una política</h2>
  {task&&<p className={g.hint}>Elige al colaborador, el beneficio y la fecha de inicio. Asignar una política no genera días automáticamente.</p>}
  <p className={s.muted}>Controla individualmente a quién corresponde cada política. Los saldos solo se generan a través del libro mayor.</p>
  <div className={s.form}>
   <div className={s.two}>
    <Select label="Empleado" placeholder="Sin empleados" value={employee||null} onChange={setEmployee} options={employees.map(e=>({ id: e.id, label: `${e.display_name} (${e.employee_number})` }))} />
    <Select label="Política" placeholder="Sin políticas" value={policy||null} onChange={setPolicy} options={policies.map(p=>({ id: p.id, label: `${p.name} · ${p.jurisdiction_code}` }))} />
   </div>
   <div className={s.two}>
    <DatePicker label="Inicio de asignación" valueText={effectiveFrom} onTextChange={e=>setEffectiveFrom(e)} />
    <DatePicker label="Fin de asignación (opcional)" valueText={effectiveTo} onTextChange={e=>setEffectiveTo(e)} />
   </div>
   <Button onClick={()=>void save()} disabled={isRunning||!employee||!policy||!effectiveFrom}>
    Asignar política
   </Button>
  </div>
  <div className={s.requestList} style={{marginTop:20}}>
   {assignments.length===0?<p className={s.muted}>Sin asignaciones registradas para este empleado.</p>:(
    assignments.map(a=><article className={s.request} key={a.id}>
     <div><strong>{policies.find(p=>p.id===a.policy_id)?.name??"Política"}</strong>
      <p>{a.effective_from} — {a.effective_to??"Vigente sin fecha final"}</p></div>
     <Button variant="secondary" onClick={()=>void end(a.id)} disabled={isRunning||!!a.effective_to}>Finalizar</Button>
    </article>)
   )}
  </div>
  </div>
  <div id="leave-accrual" hidden={task==="assignments"} className={s.preview} style={{marginTop:task?0:22}}>
   <h2>Actualizar días y horas acumulados</h2>
   {task&&<p className={g.hint}>Usa esta acción cuando necesites contabilizar beneficios ya adquiridos. Se respetan las políticas y vigencias; no se duplican créditos.</p>}
   <p className={s.muted}>Calcula y registra los derechos según los tramos y la periodicidad configurados por esta empresa (aniversarios, calendario, mensual, quincenal o catorcenal). Recupera hasta 30 días anteriores, respeta la vigencia de las asignaciones y usa el libro mayor sin duplicar créditos. La acumulación por horas trabajadas requiere una integración certificada aparte. No activa nómina ni ejecuciones automáticas.</p>
   <div className={s.actions}>
    <Button variant="secondary" onClick={()=>void run(false)} disabled={isRunning}>Registrar beneficios acumulados</Button>
    {cursor&&<Button variant="secondary" onClick={()=>void run(true)} disabled={isRunning}>Continuar siguiente lote</Button>}
   </div>
  </div>
  </section>}
  {mode==="operations"&&<>
  {(!task||task==="reconciliation")&&<section id="leave-reconciliation" className={s.panel}>
   <p className={s.eyebrow}>RR. HH. · CONCILIACIÓN Y TURNOS</p>
  <div className={s.preview}>
   <h2>Comprobar un turno con permiso parcial</h2>
   {task&&<p className={g.hint}>1. Selecciona el turno. 2. Genera su comprobante. 3. Revisa la evidencia y registra una decisión si corresponde.</p>}
   <p className={s.muted}>Registra evidencia inmutable de turnos terminados con ausencias aprobadas. Los periodos sin cobertura y las sesiones solapadas quedan para revisión; no modifica fichajes ni autoriza pagos.</p>
   <div className={s.form}>
    <Select label="Turno con permiso parcial" placeholder="Sin turnos pendientes de conciliar" value={selectedShift||null} onChange={setSelectedShift} options={reconcileShifts.map(x=>({ id: x.id, label: `${x.employee_name} · ${new Date(x.start_utc).toLocaleDateString("es-MX")}` }))} />
    <Button onClick={()=>void capture()} disabled={isRunning||!selectedShift||
      new Date(reconcileShifts.find(x=>x.id===selectedShift)?.end_utc??0)>new Date()}>Generar comprobante de conciliación</Button>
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
         {i===0&&!x.hrReview&&<Button variant="secondary" onClick={()=>void review(x.id,x.state==="COVERED"?"VALIDATE_EVIDENCE":"RETURN_FOR_CORRECTION")} disabled={isRunning}>
          {x.state==="COVERED"?"Validar evidencia":"Devolver para corrección"}
         </Button>}
        </div>
       </article>)}
   </div>
  </div>
  </section>}
  {(!task||task==="holidays")&&<LeaveHolidayCalendars organizationId={organizationId}/>}
  {(!task||task==="shifts")&&<LeaveShiftChangeReview organizationId={organizationId}/>}
  {(!task||task==="reassignment")&&<LeaveManagerReassignment organizationId={organizationId}/>}
  </>}
  {feedback&&<p className={s.notice} role="status">{feedback}</p>}
 </div></LocalizedClient>;
}
