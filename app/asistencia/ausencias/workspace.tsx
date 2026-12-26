"use client";
import LocalizedClient from "../../components/localization/client";
import {useLanguage} from "../../components/localization/provider";
import {Donut} from "../../components/emerald/charts";
import { useCallback, useEffect, useState } from "react";
import s from "./leave.module.css";
import e from "./admin-executive.module.css";
import { ClipboardCheck, Users, ShieldCheck, TriangleAlert } from "lucide-react";
import {LeaveManagerDelegations} from "./manager-delegations";
import { Button, DatePicker, Select, TextArea, TextField } from "../../ui";

type Policy={id:string;name:string;category:string;jurisdiction_code:string;is_paid:boolean;
 policy_config?:{unit_settings?:{tracking_unit?:string;allow_hourly_requests?:boolean};absence_type?:{key?:string;name?:string}}};
type RequestRow={id:string;start_date:string;end_date:string;status:string;net_deductible_units:number;
 employeeName?:string;employee_reason?:string;employee_id?:string;policy_id:string;
 approvalStage?:number;approvalRole?:"DIRECT_MANAGER"|"HR_ADMIN"|"NAMED_APPROVER";team_concurrency_warning_triggered?:boolean};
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
// New tenant-authored absence labels take precedence over the legacy category.
const absenceLabel=(p:Policy)=>p.policy_config?.absence_type?.name?.trim() || CATEGORIES[p.category] || p.name;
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
  const error=String((v as Record<string,unknown>).error??"");
  if(error==="NOT_FOUND")throw new Error("No encontramos esta información. Actualiza la página o avisa a tu administrador.");
  // Internal codes are not messages for people.
  throw new Error(error&&!/^[A-Z][A-Z0-9_]+$/.test(error)?error:"No se pudo completar la operación. Inténtalo de nuevo.");
 }
 return v as T;
}
const post=(url:string,body:unknown)=>api<Record<string,unknown>>(url,{
 method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)
});
const pretty=(v:number,unit:string)=>new Intl.NumberFormat("es-MX",{maximumFractionDigits:4}).format(v)+" "+(unit==="HOURS"?"horas":"días");
export function LeaveWorkspace({organizationId,isManager,canEdit=true,view="self"}:{organizationId:string;isManager:boolean;canEdit?:boolean;view?:"self"|"approvals"}){
  const {t: translated} = useLanguage();
 const [policies,setPolicies]=useState<Policy[]>([]);
 const [policyId,setPolicyId]=useState("");
 const [balances,setBalances]=useState<Record<string,BalanceRow>>({});
 const [requests,setRequests]=useState<RequestRow[]>([]);
 const [team,setTeam]=useState<RequestRow[]>([]);
 const [teamReady,setTeamReady]=useState(false);
 const [teamSearch,setTeamSearch]=useState("");
 const [stageFilter,setStageFilter]=useState("ALL");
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
    setTeam(result.requests);setTeamReady(true);
    return;
   }
   const [p,b,r,projections]=await Promise.all([
    api<{policies:Policy[]}>("/api/v1/leave/policies?organizationId="+organizationId),
    api<{policies:Record<string,BalanceRow>}>("/api/v1/leave/balance?organizationId="+organizationId),
    api<{requests:RequestRow[]}>("/api/v1/leave/requests?organizationId="+organizationId),
    api<{reservations:FutureReservation[]}>("/api/v1/leave/future?organizationId="+organizationId)
   ]);
   setPolicies(p.policies);setBalances(b.policies);setRequests(r.requests);setFuture(projections.reservations);
   setPolicyId(current=>current||p.policies[0]?.id||"");
  } catch(e){if(view==="approvals")setTeamReady(false);setNotice((e as Error).message);}
 },[organizationId,isManager,view]);
 useEffect(()=>{void refresh();},[refresh]);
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
  setBusy(true);setNotice("");setPreview(null);
  try{
   if(!policyId||!start||!end)throw new Error("Selecciona tipo de ausencia y fechas.");
   const p=await post("/api/v1/leave/preview",body());
   setPreview(p as unknown as Preview);
  }catch(e){setNotice((e as Error).message);}finally{setBusy(false);}
 }
 async function submit(){
  setBusy(true);setNotice("");
  try{
   const result=await post("/api/v1/leave/requests",{
    ...body(),reason,socialSecurityCertificateFolio:folio||undefined,idempotencyKey:crypto.randomUUID()
   });
   setNotice("Solicitud enviada con folio "+String(result.requestId).slice(0,8)+".");
   setPreview(null);setReason("");await refresh();
  }catch(e){setNotice((e as Error).message);}finally{setBusy(false);}
 }
 async function queueFuture(){
  setBusy(true);setNotice("");
  try{
   const result=await post("/api/v1/leave/future",{
    ...body(),reason,idempotencyKey:crypto.randomUUID()
   });
   setNotice("Intención futura "+String(result.reservationId).slice(0,8)+
    " registrada. No es una ausencia aprobada ni saldo disponible.");
   setPreview(null);await refresh();
  }catch(e){setNotice((e as Error).message);}finally{setBusy(false);}
 }
 async function cancelFuture(id:string){
  const explanation=window.prompt(translated("Motivo para cancelar este compromiso futuro:"));
  if(!explanation?.trim())return;
  setBusy(true);setNotice("");
  try{
   await post("/api/v1/leave/future/"+id+"/cancel",{organizationId,reason:explanation.trim()});
   setNotice("Compromiso futuro cancelado; su proyección vuelve a estar disponible.");
   await refresh();
  }catch(e){setNotice((e as Error).message);}finally{setBusy(false);}
 }
 async function convertFuture(id:string){
  setBusy(true);setNotice("");
  try{
   const result=await post("/api/v1/leave/future/"+id+"/convert",{organizationId});
   setNotice("Convertido en solicitud "+String(result.requestId).slice(0,8)+
    ". Todavía requiere el flujo normal de aprobaciones.");
   await refresh();
  }catch(e){setNotice((e as Error).message);}finally{setBusy(false);}
 }
 async function decide(id:string,decision:"APPROVED"|"REJECTED"){
  const reason=decision==="REJECTED"?window.prompt(translated("Motivo del rechazo:")):null;
  if(decision==="REJECTED"&&!reason?.trim())return;
  setBusy(true);setNotice("");
  try{
   const result=await post("/api/v1/leave/requests/"+id+"/decision",
    {organizationId,decision,reason,idempotencyKey:crypto.randomUUID()});
   setNotice(decision==="REJECTED"?"Solicitud rechazada y reserva liberada.":
     result.nextStageRequired?"Primera aprobación registrada. Pendiente de Recursos Humanos.":"Solicitud aprobada.");
   await refresh();
  }catch(e){setNotice((e as Error).message);}finally{setBusy(false);}
 }
 async function cancel(id:string){
  const reason=window.prompt(translated("Motivo de cancelación (queda registrado en auditoría):"));
  if(!reason?.trim())return;
  setBusy(true);setNotice("");
  try{
   await post("/api/v1/leave/requests/"+id+"/cancel",
     {organizationId,reason:reason.trim(),idempotencyKey:crypto.randomUUID()});
   setNotice("Solicitud cancelada; los saldos y turnos elegibles se reconciliaron.");
   await refresh();
  }catch(e){setNotice((e as Error).message);}finally{setBusy(false);}
 }
 const approvalLabel=(role:RequestRow["approvalRole"])=>role==="HR_ADMIN"?"Recursos Humanos":role==="NAMED_APPROVER"?"Aprobador designado":"Responsable directo";
 const filteredTeam=team.filter(r=>(stageFilter==="ALL"||r.approvalRole===stageFilter)&&`${r.employeeName??""} ${r.start_date} ${r.end_date}`.toLocaleLowerCase("es-MX").includes(teamSearch.trim().toLocaleLowerCase("es-MX")));
 return <LocalizedClient><div className={s.workspace}>
  {view==="self"&&<>
  <div className={s.layout}>
   <section className={s.panel} aria-labelledby="leave-balance-title">
    <p className={s.eyebrow}>01 · TU DISPONIBILIDAD</p><h2 id="leave-balance-title">Mis saldos</h2>
    {policies.length>0&&<BalanceDonut rows={policies.filter(p=>(p.policy_config?.unit_settings?.tracking_unit??"DAYS")==="DAYS").map(p=>({label:absenceLabel(p),value:balances[p.id]?.availableUnits??null}))} requests={requests}/>}
    {!policies.length?<p className={s.muted}>Tu empresa todavía no tiene políticas de ausencia disponibles.</p>:(
     <div className={s.balanceGrid}>{policies.map(p=>{
      const b=balances[p.id],count=b?.availableUnits??0,unit=p.policy_config?.unit_settings?.tracking_unit??"DAYS";
      return <div key={p.id} className={s.balance}>
       <span>{absenceLabel(p)}</span>
       <strong>{pretty(count,unit)}</strong>
       <small>{p.name} · {p.jurisdiction_code}</small>
      </div>;
     })}</div>
    )}
   </section>
   {canEdit&&<section className={s.panel} aria-labelledby="leave-new-title">
    <p className={s.eyebrow}>02 · PLANEA TU TIEMPO</p><h2 id="leave-new-title">Nueva solicitud</h2>
    <div className={s.form}>
     <Select label="Tipo de ausencia" value={policyId} onChange={v=>{setPolicyId(v);setPreview(null);}} options={policies.map(p=>({ id: p.id, label: absenceLabel(p)===p.name?p.name:absenceLabel(p)+" · "+p.name }))} />
     <div className={s.two}>
      <DatePicker label="Desde" valueText={start} onTextChange={e=>{setStart(e);setPreview(null);}} />
      <DatePicker label="Hasta" valueText={end} onTextChange={e=>{setEnd(e);setPreview(null);}} />
     </div>
     <div className={s.two}>
      <Select label="Porción" value={portion} onChange={v=>{setPortion(v);setPreview(null);}} options={[{ id: "FULL_DAY", label: "Día completo" }, { id: "HALF_DAY_AM", label: "Medio día · mañana" }, { id: "HALF_DAY_PM", label: "Medio día · tarde" }, ...(allowedHours ? [{ id: "HOURLY", label: "Por horas" }] : [])]} />
      {portion==="HOURLY"&&<TextField label="Horas de ausencia" value={hours} onChange={e=>{setHours(e);setPreview(null);}} inputMode="decimal" />}
     </div>
     {portion==="HOURLY"&&<TextField label="Comienzo del permiso: horas desde el inicio de tu turno programado" inputMode="decimal" value={offsetHours} onChange={v=>{setOffsetHours(v);setPreview(null);}} hint="Ejemplo: 2 significa que el permiso inicia dos horas después del comienzo del turno. Se admite un solo día y turno sin descanso no localizado. Los tramos intermedios requieren conciliar las sesiones de trabajo." />}
     <TextArea label="Motivo (privado)" maxLength={4000} value={reason} onChange={e=>setReason(e)} rows={3} />
     {selected?.category==="SICK_LEAVE_SOCIAL_SECURITY"&&<TextField label="Folio de incapacidad" maxLength={64} placeholder="Folio IMSS / Seguridad social" value={folio} onChange={e=>setFolio(e)} />}
     <Button onClick={doPreview} disabled={busy||!start||!end||!policyId}>Simular días y saldo</Button>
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
      <Button onClick={submit} disabled={busy||!preview.canSubmitNow}>Enviar solicitud</Button>
      {preview.canQueueFuture&&<Button variant="secondary" onClick={queueFuture} disabled={busy}>
       Registrar intención futura (sin aprobación)
      </Button>}
     </div>
    </div>}
   </section>}
  </div>
  {!canEdit&&view==="self"&&<p className={s.notice}>Tu administrador habilitó este módulo solo para consulta. Las solicitudes y cambios están desactivados.</p>}
  {notice&&<p role="status" className={s.notice}>{notice}</p>}
  <section className={s.panel}>
   <p className={s.eyebrow}>03 · HISTORIAL</p><h2 id="leave-requests-title">Mis solicitudes</h2>
   {!requests.length?<p className={s.muted}>Todavía no has solicitado ausencias.</p>:(
    <div className={s.requestList}>{requests.map(r=><article key={r.id} className={s.request}>
     <div><strong>{r.start_date} — {r.end_date}</strong><p>{policies.find(p=>p.id===r.policy_id)?.name??"Ausencia"} · {r.net_deductible_units} unidades</p></div>
     <div className={s.actions}>
       <span className={s.tag}>{STATUS[r.status]??r.status}</span>
       {canEdit&&["PENDING_APPROVAL","APPROVED"].includes(r.status)&&
         <Button variant="secondary" onClick={()=>void cancel(r.id)} disabled={busy}>Cancelar</Button>}
      </div>
    </article>)}</div>
   )}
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
      <Button variant="secondary" onClick={()=>void convertFuture(r.id)} disabled={busy||new Date().toISOString().slice(0,10)<r.projected_grant_date}>Convertir en solicitud</Button>
      <Button variant="secondary" onClick={()=>void cancelFuture(r.id)} disabled={busy}>Cancelar intención</Button>
    </div>}
   </article>)}</div>
  </section>}
  </>}
  {isManager&&view==="approvals"&&<section className={s.panel} id="leave-approval-inbox" aria-labelledby="leave-approval-title">
    <p className={s.eyebrow}>BANDEJA DE TRABAJO · ETAPAS AUTORIZADAS</p><h2 id="leave-approval-title">Solicitudes por aprobar</h2>
    <div className={e.metrics}>{[
      {label:"Solicitudes cargadas",value:new Set(team.map(r=>r.id)).size,icon:ClipboardCheck,tone:"green"},
      {label:"Responsable directo",value:team.filter(r=>r.approvalRole==="DIRECT_MANAGER").length,icon:Users,tone:"green"},
      {label:"RR. HH. y designados",value:team.filter(r=>r.approvalRole==="HR_ADMIN"||r.approvalRole==="NAMED_APPROVER").length,icon:ShieldCheck,tone:"green"},
      {label:"Solicitudes con alerta",value:new Set(team.filter(r=>r.team_concurrency_warning_triggered).map(r=>r.id)).size,icon:TriangleAlert,tone:"amber"},
    ].map(({icon:Icon,...m})=><div key={m.label} className={e.metric} data-tone={m.tone}><Icon size={24} aria-hidden="true"/><div><strong>{teamReady?m.value:"—"}</strong><small>{m.label}</small></div></div>)}</div>
    <div className={e.toolbar}><label>Buscar por persona o fecha<input value={teamSearch} onChange={ev=>setTeamSearch(ev.target.value)} placeholder="Nombre o fecha AAAA-MM-DD"/></label>
     <label>Etapa de aprobación<select value={stageFilter} onChange={ev=>setStageFilter(ev.target.value)}><option value="ALL">Todas las etapas</option><option value="DIRECT_MANAGER">Responsable directo</option><option value="HR_ADMIN">Recursos Humanos</option><option value="NAMED_APPROVER">Aprobador designado</option></select></label>
     <Button variant="secondary" onClick={()=>void refresh()} disabled={busy}>Actualizar</Button><span>{teamReady?`${filteredTeam.length} de ${team.length} etapas cargadas`:"Bandeja sin confirmar"} · máximo 200 etapas</span></div>
    {!canEdit&&<p className={s.notice}>Acceso de consulta. No tienes permiso para resolver solicitudes.</p>}
    {!teamReady?<p className={s.muted}>Consultando bandeja o datos no disponibles.</p>:!filteredTeam.length?<p className={s.muted}>{team.length?"No hay solicitudes que coincidan con los filtros.":"No hay solicitudes pendientes."}</p>:(
     <div className={s.requestList}>{filteredTeam.map(r=><article key={r.id+":"+String(r.approvalStage??1)} className={s.request}>
      <div className={e.identity}><span className={e.avatar} aria-hidden="true">{(r.employeeName??"Empleado").trim().split(/\s+/).slice(0,2).map(x=>x.charAt(0)).join("").toUpperCase()}</span><div><strong>{r.employeeName??"Empleado"}</strong><p>{r.start_date} — {r.end_date} · {r.net_deductible_units} unidades</p>
       <span className={e.stage}>{approvalLabel(r.approvalRole)} · Etapa {r.approvalStage??1}</span>
        {r.team_concurrency_warning_triggered&&<p className={s.warning}>Advertencia de cobertura: RR. HH. debe revisar disponibilidad del equipo.</p>}</div></div>
      <div className={s.actions}>
       {canEdit&&<Button variant="secondary" onClick={()=>void decide(r.id,"APPROVED")} disabled={busy}>Aprobar</Button>}
       {canEdit&&<Button variant="secondary" onClick={()=>void decide(r.id,"REJECTED")} disabled={busy}>Rechazar</Button>}
      </div>
     </article>)}</div>
    )}
   </section>}
  {canEdit&&isManager&&view==="approvals"&&<LeaveManagerDelegations organizationId={organizationId}/>}
  {view==="approvals"&&notice&&<p role="status" className={s.notice}>{notice}</p>}
 </div></LocalizedClient>;
}

/** Emerald Premium 2.0: real day balances only (hour-based policies are listed below, not mixed). */
function BalanceDonut({rows,requests}:{rows:{label:string;value:number|null}[];requests:RequestRow[]}){
 const ok=rows.filter(r=>typeof r.value==="number"&&Number.isFinite(r.value)&&r.value>0) as {label:string;value:number}[];
 if(!ok.length)return null;
 const total=ok.reduce((n,r)=>n+r.value,0);
 const fmt=(v:number)=>new Intl.NumberFormat("es-MX",{maximumFractionDigits:1}).format(v);
 const pending=requests.filter(r=>String(r.status??"").toUpperCase().includes("PENDING")).length;
 const tones=["primary","secondary","muted"] as const;
 const dots=["#10B981","#0B4037","#A7F3D0"];
 return <LocalizedClient><div className="ep2-donut-row" style={{margin:"6px 0 18px"}}>
  <Donut label="Días disponibles por tipo de ausencia" value={fmt(total)} caption="días disponibles" size={156}
   segments={ok.map((r,i)=>({label:r.label,value:r.value,tone:tones[Math.min(i,2)]}))}/>
  <ul className="ep2-legend">
   {ok.map((r,i)=><li key={r.label+i} style={{["--dot" as string]:dots[Math.min(i,2)]}}><span>{r.label}</span><b>{fmt(r.value)} días</b></li>)}
   {pending>0&&<li style={{["--dot" as string]:"#F5B83D"}}><span>Solicitudes pendientes</span><b>{pending}</b></li>}
  </ul>
 </div></LocalizedClient>;
}
