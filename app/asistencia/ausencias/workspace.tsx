"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import s from "./leave.module.css";
import {LeaveManagerDelegations} from "./manager-delegations";

type Policy={id:string;name:string;category:string;jurisdiction_code:string;is_paid:boolean;
 policy_config?:{unit_settings?:{tracking_unit?:string;allow_hourly_requests?:boolean}}};
type RequestRow={id:string;start_date:string;end_date:string;status:string;net_deductible_units:number;
 employeeName?:string;employee_reason?:string;employee_id?:string;policy_id:string;
 approvalStage?:number;approvalRole?:"DIRECT_MANAGER"|"HR_ADMIN";team_concurrency_warning_triggered?:boolean};
type BalanceRow={availableUnits:number;buckets:Array<{bucketId:string;expiresAt:string|null;units:number}>};
type Preview={calendarDays:number;netDeductibleUnits:number;projectedAvailableUnits:number;projectedSufficient:boolean;
 projectionOnly:boolean;partialLeavePreviewOnly?:boolean;policyWarnings?:string[];canSubmitNow:boolean;canQueueFuture?:boolean;
 partialBlocker?:string|null;employeeTimezone?:string;partialInterval?:{startUtc:string;endUtc:string;minutes:number;netUnits:number}|null;excludedDates:Array<{date:string;reason:string}>};
type FutureReservation={id:string;policy_id:string;requested_start:string;requested_end:string;
 projected_grant_date:string;requested_units:number;projected_units:number;status:string;converted_request_id:string|null};
const FUTURE_STATUS:Record<string,string>={WAITING_ACCRUAL:"Esperando devengo",CANCELLED:"Cancelado",CONVERTED:"Convertido en solicitud"};
const CATEGORIES:Record<string,string>={
 VACATION_STATUTORY:"Vacaciones",PERSONAL_PTO:"Tiempo personal",SICK_LEAVE_COMPANY:"Incapacidad / Empresa",
 SICK_LEAVE_SOCIAL_SECURITY:"Incapacidad / Seguridad social",MATERNITY_PATERNITY:"Maternidad y paternidad",
 BEREAVEMENT:"Duelo",UNPAID_LEAVE:"Permiso sin goce",COMP_TIME_USED:"Tiempo compensatorio",
 JURY_DUTY_CIVIC:"Deber cívico"
};
const STATUS:Record<string,string>={PENDING_APPROVAL:"Pendiente",APPROVED:"Aprobada",REJECTED:"Rechazada",
 CANCELLED:"Cancelada",INTERRUPTED_BY_SICK_LEAVE:"Interrumpida por incapacidad"};
const PARTIAL_BLOCKER_LABELS:Record<string,string>={
 PARTIAL_ONE_DATE_ONLY:"selecciona un solo día",
 PARTIAL_ONE_SCHEDULED_SHIFT_REQUIRED:"se requiere exactamente un turno asignado",
 PARTIAL_SHIFT_BREAK_POSITION_REQUIRED:"se necesita localizar el descanso dentro del turno",
 HOURLY_INTERVAL_OUTSIDE_SHIFT:"el horario indicado está fuera del turno",
 PARTIAL_NET_UNIT_MISMATCH:"el descuento no coincide con el intervalo",
};
const POLICY_WARNING_LABELS:Record<string,string>={
 LEAVE_BLACKOUT_PERIOD:"Las fechas incluyen un periodo restringido por la política.",
 LEAVE_ADVANCE_NOTICE_REQUIRED:"La política exige solicitar con mayor anticipación.",
 LEAVE_REQUEST_LENGTH_OUT_OF_POLICY:"La duración no está permitida por la política.",
 LEAVE_WAITING_PERIOD_NOT_MET:"Aún no se cumple la antigüedad mínima para solicitar.",
};
async function api<T>(url:string, options?:RequestInit):Promise<T>{
 const r=await fetch(url,{credentials:"same-origin",cache:"no-store",...options});
 const v=await r.json().catch(()=>({}));
 if(!r.ok){
  const detail=String((v as Record<string,unknown>).detail??"");
  if(detail.includes("LEAVE_IN_PROGRESS_NEEDS_PAYROLL_RECONCILIATION"))
   throw new Error("La ausencia ya comenzó. Solicita a RR. HH. una conciliación de asistencia antes de modificarla.");
  if(detail.includes("LEAVE_SUPERVISOR_ASSIGNMENT_CHANGED"))
   throw new Error("Cambió el responsable del empleado. RR. HH. puede reasignar esta aprobación sin cancelar la solicitud.");
  if(detail.includes("LEAVE_APPROVER_NOT_ASSIGNED"))
   throw new Error("No tienes autorización para aprobar esta solicitud.");
  throw new Error((v.error as string)||"No se pudo completar la operación.");
 }
 return v as T;
}
const post=(url:string,body:unknown)=>api<Record<string,unknown>>(url,{
 method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)
});
const pretty=(v:number,unit:string)=>new Intl.NumberFormat("es-MX",{maximumFractionDigits:4}).format(v)+" "+(unit==="HOURS"?"horas":"días");
export function LeaveWorkspace({organizationId,isManager,canEdit=true,view="self"}:{organizationId:string;isManager:boolean;canEdit?:boolean;view?:"self"|"approvals"}){
 const [policies,setPolicies]=useState<Policy[]>([]);
 const [policyId,setPolicyId]=useState("");
 const [balances,setBalances]=useState<Record<string,BalanceRow>>({});
 const [requests,setRequests]=useState<RequestRow[]>([]);
 const [requestsCursor,setRequestsCursor]=useState<string|null>(null);
 const [requestsPageCursor,setRequestsPageCursor]=useState<string|null>(null);
 const [requestsBackstack,setRequestsBackstack]=useState<Array<string|null>>([]);
 const [historyLoading,setHistoryLoading]=useState<"older"|"newer"|null>(null);
 const [team,setTeam]=useState<RequestRow[]>([]);
 const [future,setFuture]=useState<FutureReservation[]>([]);
 const [start,setStart]=useState("");
 const [end,setEnd]=useState("");
 const [portion,setPortion]=useState("FULL_DAY");
 const [hours,setHours]=useState("2");
 const [offsetHours,setOffsetHours]=useState("0");
 const [reason,setReason]=useState("");
 const [folio,setFolio]=useState("");
 const [preview,setPreview]=useState<Preview|null>(null);
 const [busy,setBusy]=useState(false);
 const actionPending=useRef(false);
 const [notice,setNotice]=useState("");
 const selected=policies.find(x=>x.id===policyId);
 const unit=selected?.policy_config?.unit_settings?.tracking_unit??"DAYS";
 const allowedHours=selected?.policy_config?.unit_settings?.allow_hourly_requests===true;
 const refresh=useCallback(async()=>{
  try{
   if(view==="approvals"){
    if(!isManager)return;
    // Managers can review their assigned requests without requiring their own employee record.
    const result=await api<{requests:RequestRow[]}>("/api/v1/leave/team-requests?organizationId="+organizationId);
    setTeam(result.requests);
    return;
   }
   const [p,b,r,projections]=await Promise.all([
    api<{policies:Policy[]}>("/api/v1/leave/policies?organizationId="+organizationId),
    api<{policies:Record<string,BalanceRow>}>("/api/v1/leave/balance?organizationId="+organizationId),
    api<{requests:RequestRow[];nextCursor?:string|null}>("/api/v1/leave/requests?organizationId="+organizationId),
    api<{reservations:FutureReservation[]}>("/api/v1/leave/future?organizationId="+organizationId)
   ]);
   setPolicies(p.policies);setBalances(b.policies);setRequests(r.requests);setFuture(projections.reservations);
   setRequestsCursor(r.nextCursor??null);
   setRequestsPageCursor(null);setRequestsBackstack([]);
   setPolicyId(current=>current||p.policies[0]?.id||"");
  } catch(e){setNotice((e as Error).message);}
 },[organizationId,isManager,view]);
 useEffect(()=>{void refresh();},[refresh]);
 async function loadHistoryPage(cursor:string|null,direction:"older"|"newer"){
  if(actionPending.current||view!=="self"||(direction==="older"&&!cursor)||(direction==="newer"&&!requestsBackstack.length))return;
  actionPending.current=true;setBusy(true);setHistoryLoading(direction);setNotice("");
  try{
   const page=await api<{requests:RequestRow[];nextCursor?:string|null}>("/api/v1/leave/requests?organizationId="+encodeURIComponent(organizationId)+(cursor?"&cursor="+encodeURIComponent(cursor):""));
   if(!Array.isArray(page.requests)||page.requests.length>100||
     (page.nextCursor!==undefined&&page.nextCursor!==null&&typeof page.nextCursor!=="string"))
    throw new Error("No fue posible consultar las solicitudes anteriores. Intenta de nuevo.");
   setRequests(page.requests);
   setRequestsBackstack(current=>direction==="older"?[...current,requestsPageCursor]:current.slice(0,-1));
   setRequestsPageCursor(cursor);
   setRequestsCursor(page.nextCursor??null);
  }catch(e){setNotice((e as Error).message);}
  finally{actionPending.current=false;setBusy(false);setHistoryLoading(null);}
 }
 const body=()=>{
  const p:Record<string,unknown>={organizationId,policyId,startDate:start,endDate:end,
   startDayPortion:portion,endDayPortion:start===end?portion:"FULL_DAY"};
  if(portion==="HOURLY"){
   p.requestedHoursPerDay=Number(hours);
   p.startOffsetMinutes=Number(offsetHours)*60;
  }
  return p;
 };
 async function doPreview(){
  if(actionPending.current)return;
  actionPending.current=true;
  setBusy(true);setNotice("");setPreview(null);
  try{
   if(!policyId||!start||!end)throw new Error("Selecciona tipo de ausencia y fechas.");
   const p=await post("/api/v1/leave/preview",body());
   setPreview(p as unknown as Preview);
  }catch(e){setNotice((e as Error).message);}finally{actionPending.current=false;setBusy(false);}
 }
 async function submit(){
  if(actionPending.current)return;
  actionPending.current=true;
  setBusy(true);setNotice("");
  try{
   const result=await post("/api/v1/leave/requests",{
    ...body(),reason,socialSecurityCertificateFolio:folio||undefined,idempotencyKey:crypto.randomUUID()
   });
   setNotice("Solicitud enviada con folio "+String(result.requestId).slice(0,8)+".");
   setPreview(null);setReason("");await refresh();
  }catch(e){setNotice((e as Error).message);}finally{actionPending.current=false;setBusy(false);}
 }
 async function queueFuture(){
  if(actionPending.current)return;
  actionPending.current=true;
  setBusy(true);setNotice("");
  try{
   const result=await post("/api/v1/leave/future",{
    ...body(),reason,idempotencyKey:crypto.randomUUID()
   });
   setNotice("Intención futura "+String(result.reservationId).slice(0,8)+
    " registrada. No es una ausencia aprobada ni saldo disponible.");
   setPreview(null);await refresh();
  }catch(e){setNotice((e as Error).message);}finally{actionPending.current=false;setBusy(false);}
 }
 async function cancelFuture(id:string){
  if(actionPending.current)return;
  const explanation=window.prompt("Motivo para cancelar este compromiso futuro:");
  if(!explanation?.trim())return;
  actionPending.current=true;
  setBusy(true);setNotice("");
  try{
   await post("/api/v1/leave/future/"+id+"/cancel",{organizationId,reason:explanation.trim()});
   setNotice("Compromiso futuro cancelado; su proyección vuelve a estar disponible.");
   await refresh();
  }catch(e){setNotice((e as Error).message);}finally{actionPending.current=false;setBusy(false);}
 }
 async function convertFuture(id:string){
  if(actionPending.current)return;
  actionPending.current=true;
  setBusy(true);setNotice("");
  try{
   const result=await post("/api/v1/leave/future/"+id+"/convert",{organizationId});
   setNotice("Convertido en solicitud "+String(result.requestId).slice(0,8)+
    ". Todavía requiere el flujo normal de aprobaciones.");
   await refresh();
  }catch(e){setNotice((e as Error).message);}finally{actionPending.current=false;setBusy(false);}
 }
 async function decide(id:string,decision:"APPROVED"|"REJECTED"){
  if(actionPending.current)return;
  const reason=decision==="REJECTED"?window.prompt("Motivo del rechazo:"):null;
  if(decision==="REJECTED"&&!reason?.trim())return;
  actionPending.current=true;
  setBusy(true);setNotice("");
  try{
   const result=await post("/api/v1/leave/requests/"+id+"/decision",
    {organizationId,decision,reason,idempotencyKey:crypto.randomUUID()});
   setNotice(decision==="REJECTED"?"Solicitud rechazada y reserva liberada.":
     result.nextStageRequired?"Primera aprobación registrada. Pendiente de Recursos Humanos.":"Solicitud aprobada.");
   await refresh();
  }catch(e){setNotice((e as Error).message);}finally{actionPending.current=false;setBusy(false);}
 }
 async function cancel(id:string){
  if(actionPending.current)return;
  const reason=window.prompt("Motivo de cancelación (queda registrado en auditoría):");
  if(!reason?.trim())return;
  actionPending.current=true;
  setBusy(true);setNotice("");
  try{
   await post("/api/v1/leave/requests/"+id+"/cancel",
     {organizationId,reason:reason.trim(),idempotencyKey:crypto.randomUUID()});
   setNotice("Solicitud cancelada; los saldos y turnos elegibles se reconciliaron.");
   await refresh();
  }catch(e){setNotice((e as Error).message);}finally{actionPending.current=false;setBusy(false);}
 }
 return <div className={s.workspace} aria-busy={busy}>
  {view==="self"&&<>
  <div className={s.layout}>
   <section className={s.panel} aria-labelledby="leave-balance-title">
    <p className={s.eyebrow}>01 · TU DISPONIBILIDAD</p><h2 id="leave-balance-title">Mis saldos</h2>
    {!policies.length?<p className={s.muted}>Tu empresa todavía no tiene políticas de ausencia disponibles.</p>:(
     <div className={s.balanceGrid}>{policies.map(p=>{
      const b=balances[p.id],count=b?.availableUnits??0,unit=p.policy_config?.unit_settings?.tracking_unit??"DAYS";
      return <div key={p.id} className={s.balance}>
       <span>{CATEGORIES[p.category]??p.name}</span>
       <strong>{pretty(count,unit)}</strong>
       <small>{p.name} · {p.jurisdiction_code}</small>
      </div>;
     })}</div>
    )}
   </section>
   {canEdit&&<section className={s.panel} aria-labelledby="leave-new-title">
    <p className={s.eyebrow}>02 · PLANEA TU TIEMPO</p><h2 id="leave-new-title">Nueva solicitud</h2>
    <div className={s.form}>
     <label>Tipo de ausencia<select value={policyId} onChange={e=>{setPolicyId(e.target.value);setPreview(null);}}>
      {policies.map(p=><option key={p.id} value={p.id}>{CATEGORIES[p.category]??p.name} · {p.name}</option>)}
     </select></label>
     <div className={s.two}>
      <label>Desde<input type="date" value={start} onChange={e=>{setStart(e.target.value);setPreview(null);}} /></label>
      <label>Hasta<input type="date" min={start||undefined} value={end} onChange={e=>{setEnd(e.target.value);setPreview(null);}} /></label>
     </div>
     <div className={s.two}>
      <label>Porción<select value={portion} onChange={e=>{setPortion(e.target.value);setPreview(null);}}>
       <option value="FULL_DAY">Día completo</option>
       <option value="HALF_DAY_AM">Medio día · mañana</option>
       <option value="HALF_DAY_PM">Medio día · tarde</option>
       {allowedHours&&<option value="HOURLY">Por horas</option>}
      </select></label>
      {portion==="HOURLY"&&<label>Horas de ausencia<input type="number" step="0.25" min="0.25" max="24" value={hours} onChange={e=>{setHours(e.target.value);setPreview(null);}} /></label>}
     </div>
     {portion==="HOURLY"&&<label>Comienzo del permiso: horas desde el inicio de tu turno programado
       <input type="number" step="0.25" min="0" max="23.75" value={offsetHours} onChange={e=>{setOffsetHours(e.target.value);setPreview(null);}}/>
       <span className={s.muted}>Ejemplo: 2 significa que el permiso inicia dos horas después del comienzo del turno. Se admite un solo día y turno sin descanso no localizado. Los tramos intermedios requieren conciliar las sesiones de trabajo.</span>
     </label>}
     <label>Motivo (privado)<textarea value={reason} onChange={e=>setReason(e.target.value)} rows={3} maxLength={4000} /></label>
     {selected?.category==="SICK_LEAVE_SOCIAL_SECURITY"&&<label>Folio de incapacidad<input value={folio} maxLength={64} onChange={e=>setFolio(e.target.value)} placeholder="Folio IMSS / Seguridad social" /></label>}
     <button type="button" className={s.primary} disabled={busy||!start||!end||!policyId} onClick={doPreview}>Simular días y saldo</button>
    </div>
    {preview&&<div className={s.preview}>
     <p className={s.eyebrow}>Proyección</p>
     <div className={s.previewStats}>
      <div><small>Días calendario</small><strong>{preview.calendarDays}</strong></div>
      <div><small>Descuento neto</small><strong>{pretty(preview.netDeductibleUnits,unit)}</strong></div>
      <div><small>Saldo proyectado</small><strong>{pretty(preview.projectedAvailableUnits,unit)}</strong></div>
     </div>
     <p className={s.muted}>{preview.excludedDates.length} fechas excluidas por festivos o descansos.</p>
     {preview.projectionOnly&&<p className={s.warning}>Saldo proyectado con devengos futuros. La reserva todavía no puede confirmarse hasta que maduren esos devengos.</p>}
     {preview.partialLeavePreviewOnly&&<p className={s.warning}>
       La ausencia parcial no puede enviarse con este horario: {PARTIAL_BLOCKER_LABELS[preview.partialBlocker??""]??"consulta la programación del turno"}.
     </p>}
     {preview.partialInterval&&<p className={s.muted}>Intervalo programado: {new Intl.DateTimeFormat("es-MX",{
       timeZone:preview.employeeTimezone??"UTC",hour:"2-digit",minute:"2-digit",hour12:false
     }).format(new Date(preview.partialInterval.startUtc))} a {new Intl.DateTimeFormat("es-MX",{
       timeZone:preview.employeeTimezone??"UTC",hour:"2-digit",minute:"2-digit",hour12:false
     }).format(new Date(preview.partialInterval.endUtc))} ({preview.employeeTimezone??"UTC"}).
     El resto del turno conserva su disponibilidad para fichar.</p>}
     {!preview.projectedSufficient&&<p className={s.warning}>Saldo insuficiente en las fechas seleccionadas.</p>}
     {(preview.policyWarnings??[]).map(code=><p className={s.warning} key={code}>{POLICY_WARNING_LABELS[code]??code}</p>)}
     <div className={s.actions}>
      <button className={s.primary} type="button" disabled={busy||!preview.canSubmitNow} onClick={submit}>Enviar solicitud</button>
      {preview.canQueueFuture&&<button type="button" disabled={busy} onClick={queueFuture}>
       Registrar intención futura (sin aprobación)
      </button>}
     </div>
    </div>}
   </section>}
  </div>
  {!canEdit&&view==="self"&&<p className={s.notice}>Tu administrador habilitó este módulo solo para consulta. Las solicitudes y cambios están desactivados.</p>}
  {notice&&<p role="status" className={s.notice}>{notice}</p>}
  <section className={s.panel} aria-labelledby="leave-requests-title">
   <p className={s.eyebrow}>03 · HISTORIAL</p><h2 id="leave-requests-title">Mis solicitudes</h2>
   {!requests.length?<p className={s.muted}>Todavía no has solicitado ausencias.</p>:(
    <div className={s.requestList}>{requests.map(r=><article key={r.id} className={s.request}>
     <div><strong>{r.start_date} — {r.end_date}</strong><p>{policies.find(p=>p.id===r.policy_id)?.name??"Ausencia"} · {r.net_deductible_units} unidades</p></div>
     <div className={s.actions}>
       <span className={s.tag}>{STATUS[r.status]??r.status}</span>
       {canEdit&&["PENDING_APPROVAL","APPROVED"].includes(r.status)&&
         <button type="button" disabled={busy} onClick={()=>void cancel(r.id)}>Cancelar</button>}
      </div>
    </article>)}</div>
   )}
   {(requestsCursor||requestsBackstack.length>0)&&<div className={s.actions}>
    {requestsBackstack.length>0&&<button type="button" disabled={busy} aria-busy={historyLoading==="newer"} onClick={()=>void loadHistoryPage(requestsBackstack[requestsBackstack.length-1],"newer")}>
     {historyLoading==="newer"?"Cargando solicitudes…":"Solicitudes más recientes"}
    </button>}
    {requestsCursor&&<button type="button" disabled={busy} aria-busy={historyLoading==="older"} onClick={()=>void loadHistoryPage(requestsCursor,"older")}>
     {historyLoading==="older"?"Cargando solicitudes…":"Cargar solicitudes anteriores"}
    </button>}
   </div>}
  </section>
  {future.length>0&&<section className={s.panel}>
   <p className={s.eyebrow}>COMPROMISOS PROYECTADOS · NO DEVENGADOS</p>
   <h2>Mis intenciones futuras</h2>
   <p className={s.muted}>Estos registros no garantizan una aprobación, no son un saldo real y no bloquean turnos. Podrás convertirlos al adquirir los días correspondientes.</p>
   <div className={s.requestList}>{future.map(r=><article key={r.id} className={s.request}>
    <div><strong>{r.requested_start} — {r.requested_end}</strong>
      <p>{policies.find(p=>p.id===r.policy_id)?.name??"Vacaciones"} · {r.requested_units} días solicitados · {r.projected_units} por devengar</p>
      <p>Próximo devengo previsto: {r.projected_grant_date}</p>
      <span className={s.tag}>{FUTURE_STATUS[r.status]??r.status}</span>
    </div>
    {canEdit&&r.status==="WAITING_ACCRUAL"&&<div className={s.actions}>
      <button type="button" disabled={busy||new Date().toISOString().slice(0,10)<r.projected_grant_date}
        onClick={()=>void convertFuture(r.id)}>Convertir en solicitud</button>
      <button type="button" disabled={busy} onClick={()=>void cancelFuture(r.id)}>Cancelar intención</button>
    </div>}
   </article>)}</div>
  </section>}
  </>}
  {canEdit&&isManager&&view==="approvals"&&<LeaveManagerDelegations organizationId={organizationId}/>}
  {isManager&&view==="approvals"&&<section className={s.panel}>
    <p className={s.eyebrow}>04 · LIDERAZGO</p><h2>Solicitudes por aprobar</h2>
    {!team.length?<p className={s.muted}>No hay solicitudes pendientes.</p>:(
     <div className={s.requestList}>{team.map(r=><article key={r.id} className={s.request}>
      <div><strong>{r.employeeName??"Empleado"}</strong><p>{r.start_date} — {r.end_date} · {r.net_deductible_units} unidades</p>
       <p className={s.muted}>{r.approvalRole==="HR_ADMIN"?"Aprobación de RR. HH.":"Aprobación del responsable directo"}
        {" · Etapa "+String(r.approvalStage??1)}</p>
        {r.team_concurrency_warning_triggered&&<p className={s.warning}>Advertencia de cobertura: RR. HH. debe revisar disponibilidad del equipo.</p>}</div>
      <div className={s.actions}>
       {canEdit&&<button type="button" onClick={()=>void decide(r.id,"APPROVED")} disabled={busy}>Aprobar</button>}
       {canEdit&&<button type="button" onClick={()=>void decide(r.id,"REJECTED")} disabled={busy}>Rechazar</button>}
      </div>
     </article>)}</div>
    )}
   </section>}
  {view==="approvals"&&notice&&<p role="status" className={s.notice}>{notice}</p>}
 </div>;
}
