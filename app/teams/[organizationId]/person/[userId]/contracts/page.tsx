import Link from "next/link";
import {notFound} from "next/navigation";
import {BriefcaseBusiness,FileText,ShieldCheck,History,ArrowLeft} from "lucide-react";
import {createAdminSupabase} from "../../../../../../lib/admin";
import {companyContext} from "../../../../../../lib/company-server";
import {isUuid} from "../../../../../../lib/workspace-sandbox";
import LocalizedContent from "../../../../../components/localization/server";
import styles from "../employee-profile-360.module.css";
import ui from "./contracts.module.css";
import {ContractImpactPreview} from "./contract-impact-preview";
import {ContractBoundaryImpact} from "./contract-boundary-impact";
import {AttendanceCompensationApply} from "./attendance-compensation-apply";

export const dynamic="force-dynamic";
const TYPES:Record<string,string>={
  INDEFINITE:"Indefinido",FIXED_TERM:"Plazo determinado",TEMPORARY:"Temporal",
  INTERNSHIP:"Prácticas",APPRENTICESHIP:"Aprendizaje",OTHER:"Otro"
};
const CHANGES:Record<string,string>={INITIAL:"Ingreso",PROMOTION:"Promoción",CONDITIONS:"Cambio de condiciones"};
const STATUS:Record<string,string>={created:"Contrato creado",updated:"Nuevas condiciones guardadas",
  uploaded:"Documento adjuntado",overlap:"Ya existe un contrato que cubre esas fechas",
  chronology:"La fecha efectiva debe ser posterior a la versión vigente",invalid:"Revisa los datos capturados",
  file:"Solo se aceptan archivos PDF o DOCX de hasta 10 MB",missing:"No se encontró el contrato",
  corrected:"Fecha de ingreso corregida y políticas iniciales actualizadas. La corrección quedó auditada.",
  review_required:"La fecha no cambió: existen documentos o actividad histórica que requiere conciliación de RR. HH. El intento quedó registrado.",
  correction_safe:"Validación correcta: no se detectaron movimientos que impidan corregir la fecha.",
  unchanged:"No se modificó la fecha de ingreso.",
  reconciliation_resolved:"Conciliación aplicada: la fecha se corrigió sin alterar fichajes ni saldos protegidos.",
  reconciliation_rejected:"Solicitud de corrección rechazada y decisión guardada en el historial.",
  reconciliation_closed:"El caso ya fue atendido. Actualiza el expediente para revisar su estado.",
  reconciliation_stale:"El inicio del contrato cambió desde la solicitud; el caso debe revisarse antes de decidir.",
  exception_documented:"Excepción administrativa documentada. Se conservó la fecha de ingreso original y toda la evidencia histórica.",
  exception_existing:"Esta excepción ya estaba registrada; no se duplicó.",
  exception_pending:"No se puede cerrar: faltan revisiones o hay compensaciones sin aplicación confirmada.",
  exception_independence_required:"Se requiere un propietario diferente de quien solicitó la corrección.",
  exception_not_eligible:"Este caso no cumple las condiciones para una excepción. Revisa las acciones o utiliza la ruta de corrección segura.",
  compensation_disposition_required:"Existen compensaciones autorizadas; esta solicitud no puede rechazarse ni reintentarse sin completar su disposición auditada.",
  evidence_captured:"Se guardó un diagnóstico inmutable de conciliación, con su huella digital y acciones de revisión.",
  evidence_existing:"La evidencia no cambió desde la captura anterior; se conservó el mismo diagnóstico.",
  review_recorded:"Se registró tu revisión. Los documentos y movimientos originales permanecen intactos.",
  review_existing:"Esta misma decisión ya estaba registrada. No se duplicó la auditoría.",
  evidence_required:"Captura primero un diagnóstico actualizado del caso.",
  evidence_stale:"El diagnóstico fue actualizado. Revisa la evidencia más reciente antes de decidir.",
  proposal_created:"Se guardó la propuesta con huella de auditoría. No se contabilizaron saldos ni minutos.",
  proposal_existing:"Esta propuesta ya estaba registrada. No se duplicó.",
  proposal_review_required:"Antes de proponer una diferencia, marca el hallazgo como «Requiere ajuste».",
  comp_auth_approved:"El propietario independiente autorizó la propuesta. Aún no se han aplicado saldos ni minutos.",
  comp_auth_rejected:"El propietario rechazó la propuesta sin alterar los registros originales.",
  comp_auth_existing:"La misma autorización ya estaba registrada; no se duplicó.",
  comp_auth_decided:"Esta propuesta ya tiene una decisión definitiva e inmutable.",
  auth_owner_required:"Solo el propietario de la empresa puede autorizar una propuesta.",
  leave_posted:"Compensación de Time Off aplicada con asiento equilibrado y auditoría.",
  leave_already_posted:"Este ajuste ya se contabilizó antes; no se duplicó.",
  leave_post_insufficient:"No hay saldo suficiente en la bolsa para descontar los días propuestos.",
  leave_post_bucket_ineligible:"La bolsa está cerrada, vencida o aún no entra en vigor.",
  leave_already_reconciled:"Ya existe un asiento compensatorio para esta bolsa y caso.",
  leave_post_needs_approval:"Se requiere autorización independiente del propietario antes de aplicar.",
  leave_post_employee_inactive:"El empleado no está activo; requiere revisión manual antes de contabilizar.",
  attendance_posted:"Minutos retroactivos registrados en un periodo abierto, sin alterar fichajes ni nómina.",
  attendance_already_applied:"Este ajuste de minutos ya estaba aplicado. No se duplicó.",
  attendance_applied_conflict:"La propuesta ya fue aplicada con otra categoría o periodo; no se repitió.",
  attendance_orig_not_locked:"El periodo original todavía no está cerrado o exportado.",
  attendance_target_invalid:"El periodo de destino no está abierto o no es posterior al original.",
  attendance_category_invalid:"La categoría solicitada no consta en la tarjeta original.",
  attendance_insufficient_minutes:"La categoría original no tiene minutos suficientes para este descuento.",
  attendance_day_reconciled:"Este día y categoría ya tienen conciliación registrada.",
  attendance_source_missing:"No existe una tarjeta original con periodo verificable.",
  error:"No se pudo completar la operación. Revisa la configuración del módulo y vuelve a intentarlo"};
type Contract = {id:string;started_on:string;ended_on:string|null;contract_type:string;contract_status:string;country_code:string;tt_employee_id:string|null};
type Terms={id:string;contract_id:string;version_no:number;effective_date:string;change_type:string;job_title:string;job_level:string|null;department:string|null;
 legal_entity:string|null;work_location:string|null;working_hours_per_week:number|null;working_days:number[];probation_ends_on:string|null;
 compensation_amount:number|null;compensation_currency:string;compensation_frequency:string;notes:string|null;created_at:string};
type Doc={id:string;contract_id:string;version_id:string|null;filename:string;byte_size:number;created_at:string;mime_type:string};
type Activity={id:string;contract_id:string;actor_id:string;action:string;created_at:string;detail:Record<string,unknown>};
type ReconCase={id:string;contract_id:string;old_start:string;proposed_start:string;reason:string;
 status:"OPEN"|"RESOLVED"|"REJECTED"|"DOCUMENTED_EXCEPTION";
 blockers:Record<string,boolean>;created_at:string;requested_by:string;
 resolved_at:string|null;resolved_by:string|null;resolution_note:string|null};
type ReconFinalDisposition={
 id:string;case_id:string;evidence_id:string;disposition_sha256:string;
 evidence_sha256:string;decision_note:string;decided_at:string;decided_by:string;
 original_start:string;proposed_start:string;
};
type ReconEvidence={
 id:string;case_id:string;contract_id:string;captured_at:string;evidence_sha256:string;
 snapshot:{
  recommendedActions?:Array<{code:string;mode:string;note:string}>;
  impact?:{status?:string;counts?:Record<string,number>};
 }
};
type ReconActionReview={
 id:string;case_id:string;evidence_id:string;action_code:string;
 decision:"VERIFIED"|"ADJUSTMENT_REQUIRED"|"NOT_APPLICABLE";
 note:string;reviewed_at:string;
};
type CompensationProposal={
 id:string;case_id:string;evidence_id:string;kind:"LEAVE_BALANCE"|"ATTENDANCE_MINUTES";
 leave_bucket_id:string|null;attendance_date:string|null;
 delta_units:number|null;delta_minutes:number|null;reason:string;proposed_at:string;proposed_by:string;
};
type CompensationAuthorization={
 id:string;proposal_id:string;decision:"APPROVE"|"REJECT";
 decided_by:string;decided_at:string;reason:string;
};
type LeaveApplication={
 id:string;proposal_id:string;journal_id:string;delta_units:number;
 posted_on:string;posted_at:string;
};
type AttendanceApplication={
 id:string;proposal_id:string;retroactive_adjustment_id:string;
 original_period_id:string;target_period_id:string;
 bucket:string;work_date:string;delta_minutes:number;applied_at:string;
};
const REVIEW_STATUS:Record<string,string>={
 VERIFIED:"Verificado",ADJUSTMENT_REQUIRED:"Requiere ajuste",
 NOT_APPLICABLE:"No aplica"
};
const BLOCKERS:Record<string,string>={leaveLedger:"Saldos de vacaciones",leaveRequests:"Solicitudes de ausencia",
 workSessions:"Jornadas registradas",timecards:"Hojas calculadas",punches:"Fichajes originales",
 scheduledShifts:"Turnos asignados",contractDocuments:"Documentos del contrato",
 policyTimeline:"Historial de políticas",legacyHireMismatch:"Fecha de asistencia diferente"};
function localDate(date:string|null){return date?new Date(date+"T12:00:00Z").toLocaleDateString("es-MX",{day:"numeric",month:"short",year:"numeric"}):"Sin fecha de término";}
function Fields({defaults,mode}:{defaults?:Contract&{latest?:Terms};mode:"create"|"conditions"}){
 const l=defaults?.latest;
 return <>
  <div className={ui.formGrid}>
    <label>Puesto o posición<input name="job_title" defaultValue={l?.job_title??""} maxLength={160} required placeholder="Ej. Product Specialist"/></label>
    <label>Tipo de contrato<select name="contract_type" defaultValue={defaults?.contract_type??"INDEFINITE"} required disabled={mode==="conditions"}>
      {Object.entries(TYPES).map(([key,value])=><option key={key} value={key}>{value}</option>)}</select>
      {mode==="conditions"&&<input type="hidden" name="contract_type" value={defaults?.contract_type}/>}</label>
    <label>Fecha de inicio<input type="date" name="start_date" defaultValue={defaults?.started_on} required readOnly={mode==="conditions"}/></label>
    <label>Fecha de finalización<input type="date" name="end_date" defaultValue={defaults?.ended_on??""} readOnly={mode==="conditions"}/></label>
    {mode==="conditions"&&<label>Condiciones efectivas desde<input type="date" name="effective_date" min={defaults?.started_on} max={defaults?.ended_on??undefined} required/></label>}
    {mode==="conditions"&&<label>Tipo de actualización<select name="change_type" defaultValue="CONDITIONS"><option value="CONDITIONS">Actualizar condiciones</option><option value="PROMOTION">Promover empleado</option></select></label>}
    <label>País del contrato<input name="country_code" defaultValue={defaults?.country_code??"MX"} maxLength={2} required readOnly={mode==="conditions"}/></label>
    <label>Nivel / categoría<input name="job_level" defaultValue={l?.job_level??""} maxLength={160}/></label>
    <label>Departamento<input name="department" defaultValue={l?.department??""} maxLength={160}/></label>
    <label>Entidad legal<input name="legal_entity" defaultValue={l?.legal_entity??""} maxLength={160}/></label>
    <label>Centro o modalidad de trabajo<input name="work_location" defaultValue={l?.work_location??""} maxLength={160}/></label>
    <label>Horas semanales contratadas<input type="number" name="hours_per_week" defaultValue={l?.working_hours_per_week??40} min={0} max={80} step="0.5"/></label>
    <label>Días laborables (1=lunes, 7=domingo)<input name="working_days" defaultValue={l?.working_days?.join(",")??"1,2,3,4,5"} maxLength={40} required/></label>
    <label>Fin del periodo de prueba<input type="date" name="probation_ends_on" defaultValue={l?.probation_ends_on??""}/></label>
    <label>Compensación pactada (opcional)<input name="compensation_amount" type="number" min={0} step="0.01" defaultValue={l?.compensation_amount??""}/></label>
    <label>Moneda<input name="compensation_currency" maxLength={3} defaultValue={l?.compensation_currency??"MXN"}/></label>
    <label>Frecuencia<select name="compensation_frequency" defaultValue={l?.compensation_frequency??"MONTHLY"}>
      <option value="MONTHLY">Mensual</option><option value="BIWEEKLY">Quincenal</option><option value="WEEKLY">Semanal</option>
      <option value="HOURLY">Por hora</option><option value="ANNUAL">Anual</option></select></label>
  </div>
  <label>Notas contractuales<textarea name="notes" rows={3} maxLength={3000} defaultValue={l?.notes??""} placeholder="Cláusulas o condiciones particulares"/></label>
 </>;
}
export default async function EmployeeContractsPage({params,searchParams}:{
 params:Promise<{organizationId:string;userId:string}>;searchParams:Promise<{result?:string}>
}){
 const {organizationId:org,userId}=await params;
 if(!isUuid(org)||!isUuid(userId))notFound();
 const context=await companyContext(org);
 if(!context)notFound();
 const canManage=context.manager;
 const canAuthorize=context.membership.role==="owner";
 if(!canManage&&context.user.id!==userId)notFound();
 const db=createAdminSupabase();
 const {data:member}=await db.from("organization_memberships").select("display_name,job_title")
  .eq("organization_id",org).eq("user_id",userId).maybeSingle();
 if(!member)notFound();
 const {data:contracts,error}=await db.from("hr_employee_contracts")
  .select("id,started_on,ended_on,contract_type,contract_status,country_code,tt_employee_id")
  .eq("organization_id",org).eq("user_id",userId).order("started_on",{ascending:false});
 const ids=(contracts??[]).map(c=>c.id);
 const [termsResult,documentsResult,activityResult,reconResult,evidenceResult]=ids.length?await Promise.all([
  db.from("hr_employee_contract_versions")
   .select("id,contract_id,version_no,effective_date,change_type,job_title,job_level,department,legal_entity,work_location,working_hours_per_week,working_days,probation_ends_on,compensation_amount,compensation_currency,compensation_frequency,notes,created_at")
   .eq("organization_id",org).in("contract_id",ids).order("effective_date",{ascending:false}),
  db.from("hr_employee_contract_documents")
   .select("id,contract_id,version_id,filename,byte_size,created_at,mime_type")
   .eq("organization_id",org).in("contract_id",ids).order("created_at",{ascending:false}),
  db.from("hr_employee_contract_activity")
   .select("id,contract_id,actor_id,action,created_at,detail")
   .eq("organization_id",org).in("contract_id",ids).order("created_at",{ascending:false}).limit(100),
  canManage?db.from("hr_contract_reconciliation_cases")
   .select("id,contract_id,old_start,proposed_start,reason,status,blockers,created_at,requested_by,resolved_at,resolved_by,resolution_note")
   .eq("organization_id",org).in("contract_id",ids)
   .in("status",["OPEN","RESOLVED","REJECTED","DOCUMENTED_EXCEPTION"])
   .order("created_at",{ascending:false}).limit(100):
   Promise.resolve({data:[] as ReconCase[],error:null}),
  canManage?db.from("hr_contract_reconciliation_evidence")
   .select("id,case_id,contract_id,captured_at,evidence_sha256,snapshot")
   .eq("organization_id",org).in("contract_id",ids)
   .order("captured_at",{ascending:false}).limit(100):
   Promise.resolve({data:[] as ReconEvidence[],error:null})
 ]):[{data:[] as Terms[],error:null},{data:[] as Doc[],error:null},
    {data:[] as Activity[],error:null},{data:[] as ReconCase[],error:null},
    {data:[] as ReconEvidence[],error:null}];

 const all=contracts as Contract[]|null,terms=(termsResult.data??[]) as Terms[];
 const documents=(documentsResult.data??[]) as Doc[],activity=(activityResult.data??[]) as Activity[];
 const reconciliation=(reconResult.data??[]) as ReconCase[];
 const evidence=(evidenceResult.data??[]) as ReconEvidence[];
 const reviewed=canManage&&reconciliation.length?
   await db.from("hr_contract_reconciliation_action_reviews")
    .select("id,case_id,evidence_id,action_code,decision,note,reviewed_at")
    .eq("organization_id",org).in("case_id",reconciliation.map(c=>c.id))
    .order("reviewed_at",{ascending:false}).limit(300):
   {data:[] as ReconActionReview[],error:null};
 const reviewRows=(reviewed.data??[]) as ReconActionReview[];
 const proposed=canManage&&reconciliation.length?
   await db.from("hr_contract_compensation_proposals")
     .select("id,case_id,evidence_id,kind,leave_bucket_id,attendance_date,delta_units,delta_minutes,reason,proposed_at,proposed_by")
     .eq("organization_id",org).in("case_id",reconciliation.map(c=>c.id))
     .order("proposed_at",{ascending:false}).limit(150):
   {data:[] as CompensationProposal[],error:null};
 const proposalRows=(proposed.data??[]) as CompensationProposal[];
 const authorized=canManage&&proposalRows.length?
  await db.from("hr_contract_compensation_authorizations")
   .select("id,proposal_id,decision,decided_by,decided_at,reason")
   .eq("organization_id",org).in("proposal_id",proposalRows.map(p=>p.id))
   .order("decided_at",{ascending:false}).limit(150):
  {data:[] as CompensationAuthorization[],error:null};
 const authorizationRows=(authorized.data??[]) as CompensationAuthorization[];
 const appliedLeave=canManage&&proposalRows.length?
  await db.from("hr_contract_leave_compensation_applications")
   .select("id,proposal_id,journal_id,delta_units,posted_on,posted_at")
   .eq("organization_id",org).in("proposal_id",proposalRows.map(p=>p.id))
   .order("posted_at",{ascending:false}).limit(150):
  {data:[] as LeaveApplication[],error:null};
 const appliedRows=(appliedLeave.data??[]) as LeaveApplication[];
 const appliedAttendance=canManage&&proposalRows.length?
  await db.from("hr_contract_attendance_compensation_applications")
   .select("id,proposal_id,retroactive_adjustment_id,original_period_id,target_period_id,bucket,work_date,delta_minutes,applied_at")
   .eq("organization_id",org).in("proposal_id",proposalRows.map(p=>p.id))
   .order("applied_at",{ascending:false}).limit(150):
  {data:[] as AttendanceApplication[],error:null};
 const attendanceRows=(appliedAttendance.data??[]) as AttendanceApplication[];
 const finalDispositions=canManage&&reconciliation.length?
  await db.from("hr_contract_reconciliation_final_dispositions")
   .select("id,case_id,evidence_id,disposition_sha256,evidence_sha256,decision_note,decided_at,decided_by,original_start,proposed_start")
   .eq("organization_id",org).in("case_id",reconciliation.map(c=>c.id))
   .order("decided_at",{ascending:false}).limit(100):
  {data:[] as ReconFinalDisposition[],error:null};
 const finalRows=(finalDispositions.data??[]) as ReconFinalDisposition[];





 const loadingError=Boolean(error||termsResult.error||documentsResult.error||
   activityResult.error||reconResult.error||evidenceResult.error||reviewed.error||proposed.error||authorized.error||appliedLeave.error||appliedAttendance.error||finalDispositions.error);

 const status=(await searchParams).result;
 const endpoint="/api/hr/employee-contracts?organizationId="+encodeURIComponent(org);
 const firstStart=all?.length?all.reduce((earliest,c)=>c.started_on<earliest?c.started_on:earliest,all[0].started_on):null;
 const hasOpenEnded=all?.some(c=>!c.ended_on);
 return <LocalizedContent><main className={"wrap "+styles.root}>
  <header className={styles.hero}><div>
   <span className={styles.eyebrow}>GARCILOGA · EXPEDIENTE DE PERSONAL</span>
   <h1>Contratos y condiciones laborales</h1>
   <p><strong translate="no">{member.display_name}</strong> · <span translate="no">{member.job_title??"Puesto por definir"}</span></p>
   <p>Historial por fechas efectivas, archivos privados y condiciones autorizadas. Sin generar cobros ni nómina.</p>
   <nav className={styles.topActions}><Link href={"/teams/"+org+"/person/"+userId}><ArrowLeft size={16}/> Expediente 360</Link>
    <Link href={"/time-off?empresa="+org}>Time Off</Link><Link href={"/asistencia?empresa="+org}>Time Tracking</Link></nav>
  </div><span className={styles.private}><ShieldCheck size={16}/> {canManage?"Gestión autorizada":"Mi contrato"}</span></header>
  {status&&STATUS[status]&&<p className={ui.status} role="status">{STATUS[status]}</p>}
  {loadingError?<section className={styles.formCard}><h2>No fue posible consultar contratos.</h2>
    <p>Es posible que aún no se haya aplicado la migración del módulo. No se muestra información de ejemplo.</p></section>:<>
   <section className={styles.metrics} aria-label="Resumen de contratos">
    <article><span>Contratos registrados</span><strong>{all?.length??0}</strong><small>Solo para este empleado y esta organización</small></article>
    <article><span>Ingreso más antiguo</span><strong className={ui.metricDate}>{localDate(firstStart)}</strong><small>Corte contractual para periodos de asistencia y ausencias</small></article>
    <article><span>Documentos anexados</span><strong>{documents.length}</strong><small>Almacenados en repositorio privado</small></article>
    <article><span>Versiones de condiciones</span><strong>{terms.length}</strong><small>Sin sobrescribir versiones anteriores</small></article>
   </section>
   <nav className={styles.sectionNav} aria-label="Navegación del expediente"><a href="#historial"><History size={16}/> Historial</a>
     <a href="#archivos"><FileText size={16}/> Documentos</a>{canManage&&<a href="#nuevo"><BriefcaseBusiness size={16}/> Nuevo contrato</a>}</nav>
   <section id="historial" className={styles.moduleSection}>
    <div className={styles.sectionHeading}><span className={styles.eyebrow}>VIGENCIA · ANTIGÜEDAD</span><h2>Contratos del empleado</h2>
      <p>Las modificaciones crean nuevas condiciones con fecha efectiva; el expediente anterior se conserva.</p></div>
    {!all?.length?<div className={styles.formCard}><p>No hay contratos registrados. Los cálculos anteriores deben conservar su estado hasta definir la fecha real de ingreso.</p></div>
      :all.map((contract,index)=>{
      const versions=terms.filter(v=>v.contract_id===contract.id),latest=versions[0];
      const files=documents.filter(d=>d.contract_id===contract.id);
      const events=activity.filter(e=>e.contract_id===contract.id);
      const pendingCases=reconciliation.filter(c=>c.contract_id===contract.id&&c.status==="OPEN");
      const documentedCases=reconciliation.filter(c=>c.contract_id===contract.id&&c.status==="DOCUMENTED_EXCEPTION");
      const safelyClosedCases=reconciliation.filter(c=>c.contract_id===contract.id&&
        (c.status==="RESOLVED"||c.status==="REJECTED"));
      const contractEvidence=evidence.filter(e=>e.contract_id===contract.id);
      return <article className={styles.formCard} key={contract.id}>
       <div className={ui.cardHeader}><div><h3>{TYPES[contract.contract_type]??contract.contract_type}</h3>
        <p><strong>Inicio:</strong> {localDate(contract.started_on)} · <strong>Fin:</strong> {localDate(contract.ended_on)}</p>
        <p className={ui.muted}>País: {contract.country_code} · Estado: {contract.contract_status} · ID de contrato: {contract.id.slice(0,8)}</p>
       </div><span className={ui.chip}>{contract.ended_on&&contract.ended_on<new Date().toISOString().slice(0,10)?"Finalizado":"Registrado"}</span></div>
       <div className={ui.timeline}>
        {versions.map(v=><div className={ui.timelineItem} key={v.id}>
         <p><strong>{CHANGES[v.change_type]??v.change_type} · {localDate(v.effective_date)}</strong>
           <span className={ui.muted}> Versión {v.version_no}</span></p>
         <p><span translate="no">{v.job_title}</span>{v.job_level?" · "+v.job_level:""}{v.department?" · "+v.department:""}</p>
         <p>Jornada: {v.working_hours_per_week??"—"} h/semana · Días: {v.working_days?.join(", ")??"—"}</p>
         {v.legal_entity&&<p>Entidad legal: <span translate="no">{v.legal_entity}</span></p>}
         {v.work_location&&<p>Lugar: <span translate="no">{v.work_location}</span></p>}
         {v.compensation_amount!==null&&<p>Compensación pactada: {Number(v.compensation_amount).toLocaleString("es-MX",{style:"currency",currency:v.compensation_currency||"MXN"})} · {v.compensation_frequency}</p>}
         {v.notes&&<p className={ui.muted}>{v.notes}</p>}
        </div>)}
       </div>
       <div id={index===0?"archivos":undefined} className={ui.files}>
        <h3>Documentos del contrato</h3>
        {!files.length?<p className={ui.muted}>Sin documentos anexos.</p>:<ul>{files.map(file=><li key={file.id}>
         <FileText size={17}/><Link href={"/api/hr/employee-contracts/document?organizationId="+org+"&documentId="+file.id}>
          <span translate="no">{file.filename}</span></Link><small>{Math.ceil(file.byte_size/1024)} KB · {localDate(file.created_at.slice(0,10))}</small>
        </li>)}</ul>}
       </div>
       {canManage&&<details className={ui.details}><summary>Adjuntar contrato firmado o anexo</summary>
        <form action={endpoint} method="post" encType="multipart/form-data">
         <input name="action" value="upload" type="hidden"/><input name="employee_user_id" value={userId} type="hidden"/>
         <input name="contract_id" value={contract.id} type="hidden"/>
         <label>Archivo PDF o DOCX (máximo 10 MB)<input type="file" name="contract_file" accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document" required/></label>
         <button type="submit" className="btn secondary">Guardar documento privado</button>
        </form>
       </details>}
       {canManage&&latest&&<details className={ui.details}><summary>Promover o actualizar condiciones</summary>
        <form action={endpoint} method="post">
         <input type="hidden" name="action" value="conditions"/><input type="hidden" name="employee_user_id" value={userId}/>
         <input type="hidden" name="contract_id" value={contract.id}/>
         <Fields defaults={{...contract,latest}} mode="conditions"/>
         <button type="submit" className="btn">Guardar nueva versión contractual</button>
        </form>
       </details>}
       {canManage&&pendingCases.length>0&&<section className={ui.status} aria-label="Solicitudes pendientes de conciliación">
        <h4>Conciliaciones laborales pendientes ({pendingCases.length})</h4>
        <p className={ui.muted}>Estos casos requieren revisión de RR. HH. antes de modificar registros históricos. Los movimientos originales no se han reescrito.</p>
        <ul className={ui.audit}>{pendingCases.map(c=><li key={c.id}>
          <strong>{localDate(c.old_start)} → {localDate(c.proposed_start)}</strong>
          <p className={ui.muted}>Solicitado el {localDate(c.created_at.slice(0,10))} · Folio {c.id.slice(0,8)}</p>
          <p>{c.reason}</p>
          <p className={ui.muted}>Revisión necesaria: {Object.entries(c.blockers??{})
            .filter(([,present])=>present===true).map(([key])=>BLOCKERS[key]??key).join(", ")||"Sin detalles adicionales"}</p>
          <ContractBoundaryImpact organizationId={org} employeeUserId={userId}
            contractId={contract.id} caseId={c.id}
            evidenceId={contractEvidence.find(e=>e.case_id===c.id)?.id??null}
            reviews={reviewRows.filter(r=>r.case_id===c.id)} endpoint={endpoint}
            mayDocumentException={context.membership.role==="owner"&&context.user.id!==c.requested_by}/>
          {proposalRows.some(p=>p.case_id===c.id)&&<details className={ui.details}>
            <summary>Propuestas de conciliación y aplicaciones ({proposalRows.filter(p=>p.case_id===c.id).length})</summary>
            <ul className={ui.audit}>{proposalRows.filter(p=>p.case_id===c.id).map(p=>
              <li key={p.id}>
                <strong>{p.kind==="LEAVE_BALANCE"?"Time Off":"Time Tracking"}</strong>
                {" · "+(p.kind==="LEAVE_BALANCE"
                 ?Number(p.delta_units).toLocaleString("es-MX",{maximumFractionDigits:4})+" unidades"
                 :p.delta_minutes+" minutos")}
                <p className={ui.muted}>Propuesta {localDate(p.proposed_at.slice(0,10))}
                  {" · "+(p.leave_bucket_id?"Bolsa "+p.leave_bucket_id.slice(0,8):"Día "+p.attendance_date)}
                </p>
                <p>{p.reason}</p>
                {authorizationRows.filter(a=>a.proposal_id===p.id).slice(0,1).map(a=>
                  <div key={a.id} className={ui.impactPanel}>
                    <strong>{a.decision==="APPROVE"?"Autorizada para aplicación posterior":"Rechazada por propietario"}</strong>
                    <p className={ui.muted}>Decisión de {localDate(a.decided_at.slice(0,10))}
                      {" · "+a.reason}</p>
                    <p className={ui.muted}>El historial original y los movimientos no fueron alterados.</p>
                  </div>)}
                {attendanceRows.filter(a=>a.proposal_id===p.id).map(a=>
                  <div className={ui.impactPanel} key={a.id}>
                    <strong>Aplicada en Time Tracking el {localDate(a.applied_at.slice(0,10))}</strong>
                    <p className={ui.muted}>{a.work_date} · {a.bucket.replaceAll("_"," ")}
                      {" · "+a.delta_minutes+" minutos"}</p>
                    <p className={ui.muted}>Origen {a.original_period_id.slice(0,8)}
                      {" · Destino "+a.target_period_id.slice(0,8)}
                      {" · Ajuste "+a.retroactive_adjustment_id.slice(0,8)}</p>
                    <p className={ui.muted}>Sin importe salarial; tarjeta y fichajes originales conservados.</p>
                  </div>)}
                {p.kind==="ATTENDANCE_MINUTES"&&!attendanceRows.some(a=>a.proposal_id===p.id)&&
                  authorizationRows.some(a=>a.proposal_id===p.id&&a.decision==="APPROVE"&&
                     a.decided_by===context.user.id)&&canAuthorize&&
                  <AttendanceCompensationApply organizationId={org} employeeUserId={userId}
                    contractId={contract.id} caseId={c.id} proposalId={p.id}
                    endpoint={endpoint} deltaMinutes={Number(p.delta_minutes)}/>}
                {appliedRows.filter(a=>a.proposal_id===p.id).map(a=>
                   <div className={ui.impactPanel} key={a.id}>
                     <strong>Aplicada en Time Off el {localDate(a.posted_on)}</strong>
                     <p className={ui.muted}>Movimiento compensatorio: {Number(a.delta_units).toLocaleString("es-MX")}
                       {" unidades · Libro "+a.journal_id.slice(0,8)}</p>
                     <p className={ui.muted}>Se conserva el asiento de doble partida y el historial anterior.</p>
                   </div>)}
                {p.kind==="LEAVE_BALANCE"&&!appliedRows.some(a=>a.proposal_id===p.id)&&
                  authorizationRows.some(a=>a.proposal_id===p.id&&a.decision==="APPROVE"&&
                    a.decided_by===context.user.id)&&canAuthorize&&
                  <details className={ui.details}>
                    <summary>Aplicar compensación autorizada al saldo de Time Off</summary>
                    <p className={ui.muted}>Esta acción sí contabiliza la diferencia de días en
                      la bolsa original mediante dos asientos equilibrados. No modifica
                      fichajes, documentos ni periodos cerrados; solo puede realizarse una vez.</p>
                    <form method="post" action={endpoint}>
                      <input type="hidden" name="action" value="post_leave_compensation"/>
                      <input type="hidden" name="employee_user_id" value={userId}/>
                      <input type="hidden" name="contract_id" value={contract.id}/>
                      <input type="hidden" name="case_id" value={c.id}/>
                      <input type="hidden" name="proposal_id" value={p.id}/>
                      <label><input type="checkbox" name="confirm_apply_ledger" required/>
                        Confirmo que revisé las reglas, el saldo vigente y que deseo
                        aplicar esta diferencia de {Number(p.delta_units).toLocaleString("es-MX")}
                        {" unidades al libro de vacaciones."}</label>
                      <button type="submit" className="btn">Aplicar ajuste autorizado en Time Off</button>
                    </form>
                  </details>}
                {!authorizationRows.some(a=>a.proposal_id===p.id)&&
                 canAuthorize&&context.user.id!==p.proposed_by&&context.user.id!==c.requested_by&&
                 <details className={ui.details}>
                   <summary>Autorizar o rechazar como propietario independiente</summary>
                   <form method="post" action={endpoint}>
                     <input type="hidden" name="action" value="authorize_compensation"/>
                     <input type="hidden" name="employee_user_id" value={userId}/>
                     <input type="hidden" name="contract_id" value={contract.id}/>
                     <input type="hidden" name="case_id" value={c.id}/>
                     <input type="hidden" name="proposal_id" value={p.id}/>
                     <label>Decisión
                       <select name="auth_decision" defaultValue="" required>
                         <option value="" disabled>Selecciona una decisión</option>
                         <option value="APPROVE">Autorizar para la siguiente etapa</option>
                         <option value="REJECT">Rechazar propuesta</option>
                       </select>
                     </label>
                     <label>Justificación independiente (10–500 caracteres)
                       <textarea name="auth_reason" minLength={10} maxLength={500}
                         rows={3} required placeholder="Describe la revisión de evidencia y política"/>
                     </label>
                     <label><input type="checkbox" name="confirm_no_posting" required/>
                       Confirmo que esta decisión es definitiva y no contabiliza días,
                       minutos ni modifica fichajes.</label>
                     <button className="btn secondary" type="submit">Guardar decisión inmutable</button>
                   </form>
                 </details>}
                {!authorizationRows.some(a=>a.proposal_id===p.id)&&canAuthorize&&
                 (context.user.id===p.proposed_by||context.user.id===c.requested_by)&&
                 <p className={ui.muted}>Se requiere otro propietario independiente:
                   quien solicitó o propuso el ajuste no puede autorizarlo.</p>}
                <p className={ui.muted}>Propuesta y autorización no contabilizan automáticamente.
                  Solo una aplicación explícita y validada modifica el saldo de Time Off;
                  los minutos de Time Tracking solo se aplican al siguiente periodo abierto con confirmación explícita.</p>
              </li>)}</ul>
          </details>}
          {contractEvidence.filter(e=>e.case_id===c.id).slice(0,1).map(e=>
            <div className={ui.impactPanel} key={e.id}>
              <strong>Último diagnóstico de evidencia · {localDate(e.captured_at.slice(0,10))}</strong>
              <small>Huella SHA-256: {e.evidence_sha256.slice(0,16)}…</small>
              <p className={ui.muted}>Acciones propuestas para revisión de RR. HH.:</p>
              <ul className={ui.audit}>{(e.snapshot?.recommendedActions??[]).map(a=>
                <li key={a.code}>
                  <strong>{a.code.replaceAll("_"," ")}</strong>
                  <p className={ui.muted}>{a.note}</p>
                  {reviewRows.filter(r=>r.evidence_id===e.id&&r.action_code===a.code).slice(0,1)
                    .map(r=><p key={r.id} className={ui.muted}>
                      Última decisión: <strong>{REVIEW_STATUS[r.decision]??r.decision}</strong>
                      {" · "+localDate(r.reviewed_at.slice(0,10))} · {r.note}
                    </p>)}
                  <details className={ui.details}>
                    <summary>Registrar revisión del hallazgo</summary>
                    <form action={endpoint} method="post">
                      <input type="hidden" name="action" value="review_action"/>
                      <input type="hidden" name="employee_user_id" value={userId}/>
                      <input type="hidden" name="contract_id" value={contract.id}/>
                      <input type="hidden" name="case_id" value={c.id}/>
                      <input type="hidden" name="evidence_id" value={e.id}/>
                      <input type="hidden" name="action_code" value={a.code}/>
                      <label>Decisión
                        <select name="decision" required defaultValue="">
                          <option value="" disabled>Elige una decisión</option>
                          <option value="VERIFIED">Verificado</option>
                          <option value="ADJUSTMENT_REQUIRED">Requiere ajuste</option>
                          <option value="NOT_APPLICABLE">No aplica (justificar)</option>
                        </select>
                      </label>
                      <label>Justificación (10–500 caracteres)
                        <textarea name="review_note" rows={3} minLength={10} maxLength={500}
                          placeholder="Describe la evidencia revisada y el motivo" required/>
                      </label>
                      <button type="submit" className="btn secondary">Guardar revisión auditada</button>
                    </form>
                  </details>
                </li>)}</ul>
              <p className={ui.muted}>Instantánea de solo lectura: las cifras no constituyen un ajuste ni una autorización para modificar periodos cerrados.</p>
            </div>)}
          <details className={ui.details}>
            <summary>Preparar evidencia auditada</summary>
            <form action={endpoint} method="post">
              <input type="hidden" name="action" value="capture_case"/>
              <input type="hidden" name="employee_user_id" value={userId}/>
              <input type="hidden" name="contract_id" value={contract.id}/>
              <input type="hidden" name="case_id" value={c.id}/>
              <label>Notas de revisión (10–500 caracteres)
                <textarea name="review_note" rows={3} minLength={10} maxLength={500} required
                  placeholder="Qué elementos se verificaron para el diagnóstico"/>
              </label>
              <button className="btn secondary" type="submit">Capturar diagnóstico inmutable</button>
            </form>
          </details>
          <details className={ui.details}>
            <summary>Revisar y decidir este caso</summary>
            <form action={endpoint} method="post">
              <input type="hidden" name="action" value="resolve_case"/>
              <input type="hidden" name="employee_user_id" value={userId}/>
              <input type="hidden" name="contract_id" value={contract.id}/>
              <input type="hidden" name="case_id" value={c.id}/>
              <label>Motivo de la decisión (mínimo 10 caracteres)
                <textarea name="resolution_note" minLength={10} maxLength={500} required rows={3}
                  placeholder="Indica qué evidencia revisaste y el motivo de tu decisión"/>
              </label>
              <div className={ui.formActions}>
                <button className="btn secondary" type="submit" name="resolution" value="RETRY_SAFE">
                  Revalidar y aplicar solo si es seguro
                </button>
                <button className="btn secondary" type="submit" name="resolution" value="REJECT">
                  Rechazar solicitud
                </button>
              </div>
            </form>
            <p className={ui.muted}>Revalidar no permite saltarse los bloqueos: si existen documentos firmados, fichajes o movimientos de vacaciones, la solicitud seguirá pendiente.</p>
          </details>
        </li>)}</ul>
       </section>}

       {canManage&&safelyClosedCases.length>0&&
        <details className={ui.details}>
          <summary>Historial de conciliaciones finalizadas ({safelyClosedCases.length})</summary>
          <p className={ui.muted}>Este historial distingue las fechas efectivamente
            corregidas de las solicitudes rechazadas. Cada decisión conserva su
            fecha, folio y motivo original.</p>
          <ol className={ui.audit}>{safelyClosedCases.map(c=>{
            const applied=c.status==="RESOLVED";
            const audit=events.find(e=>
              e.action===(applied?"RECONCILIATION_APPLIED":"RECONCILIATION_REJECTED")&&
              e.detail?.caseId===c.id);
            return <li key={c.id}>
              <strong>{applied?"Corrección de ingreso aplicada":"Solicitud de corrección rechazada"}</strong>
              <p className={ui.muted}>Fecha anterior: {localDate(c.old_start)}
                {" · Fecha solicitada: "+localDate(c.proposed_start)}
              </p>
              <p className={ui.muted}>Resuelto: {localDate(c.resolved_at?.slice(0,10)??null)}
                {" · Folio "+c.id.slice(0,8)}
              </p>
              {c.resolution_note&&<p>{c.resolution_note}</p>}
              {audit?
                <p className={ui.muted}>Auditoría contractual: {audit.action}
                  {" · Registro "+audit.id.slice(0,8)}</p>:
                <p className={ui.muted}>No se encontró la constancia de actividad entre
                  los registros cargados. Requiere revisión del historial completo.</p>}
              <p className={ui.muted}>{applied?
                "La fecha indicada fue corregida en esta resolución. Cambios posteriores pueden existir en el historial del contrato.":
                "La fecha solicitada no fue aplicada; se conservaron los datos contractuales vigentes al decidir."}
              </p>
            </li>;
          })}</ol>
        </details>}
       {canManage&&documentedCases.length>0&&
        <details className={ui.details}>
         <summary>Excepciones laborales documentadas ({documentedCases.length})</summary>
         <p className={ui.muted}>Estas conciliaciones fueron cerradas administrativamente
           conservando la fecha original. No representan un cambio aplicado ni una
           certificación legal.</p>
         <ul className={ui.audit}>{documentedCases.map(c=>{
           const final=finalRows.find(d=>d.case_id===c.id);
           return <li key={c.id}>
             <strong>Fecha original conservada: {localDate(c.old_start)}</strong>
             <p className={ui.muted}>Fecha solicitada: {localDate(c.proposed_start)}
               {" · Folio "+c.id.slice(0,8)+" · Decisión "+localDate(c.resolved_at?.slice(0,10)??null)}
             </p>
             <p>{c.resolution_note}</p>
             {final?<p className={ui.muted}>Huella inmutable de decisión:
               {" "+final.disposition_sha256}</p>:
               <p className={ui.muted}>No se encontró el comprobante de cierre. Requiere verificación de integridad.</p>}
             <p className={ui.muted}>Los registros originales y documentos no fueron reescritos.</p>
           </li>;
         })}</ul>
        </details>}
       {canManage&&contract.started_on===firstStart&&<details className={ui.details}>
        <summary>Corregir fecha inicial de ingreso</summary>
        <p className={ui.muted}>Si existen documentos firmados, fichajes, turnos o movimientos de vacaciones, se requiere conciliación. No se borran registros históricos.</p>
        <ContractImpactPreview endpoint={endpoint} organizationId={org}
          employeeUserId={userId} contractId={contract.id}
          startedOn={contract.started_on} endedOn={contract.ended_on}/>
       </details>}
       {events.length>0&&<details className={ui.details}><summary>Actividad y auditoría ({events.length})</summary>
        <ol className={ui.audit}>{events.map(e=><li key={e.id}>{localDate(e.created_at.slice(0,10))} · {e.action} · Autor {e.actor_id.slice(0,8)}</li>)}</ol>
       </details>}
      </article>;
    })}
   </section>
   {canManage&&<section id="nuevo" className={styles.moduleSection}><div className={styles.sectionHeading}>
      <span className={styles.eyebrow}>GESTIÓN DE RR. HH.</span><h2>Registrar nuevo contrato</h2>
      <p>Un nuevo contrato no sustituye otro vigente. Para promociones usa «Actualizar condiciones».</p>
    </div><div className={styles.formCard}>
     {hasOpenEnded?<p>Existe un contrato sin fecha de fin. Evita registrar contratos solapados; utiliza una nueva versión de condiciones.</p>:
     <form action={endpoint} method="post">
      <input name="action" type="hidden" value="create"/><input name="employee_user_id" type="hidden" value={userId}/>
      <Fields mode="create"/><button className="btn" type="submit">Crear contrato y primera versión</button>
     </form>}
    </div></section>}
  </>}
  <footer className={styles.footer}><ShieldCheck size={16}/> Los archivos solo se entregan mediante enlace temporal y permisos de la empresa. Los cambios retroactivos de ingreso requieren reconciliar antes Time Off y Time Tracking.</footer>
 </main></LocalizedContent>;
}
