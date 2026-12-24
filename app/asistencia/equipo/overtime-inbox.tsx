"use client";
import {useState} from "react";
import {useRouter} from "next/navigation";
import {postJson,explain} from "../api";
import s from "../asistencia.module.css";
import { useLanguage } from "../../components/localization/provider";
import { teamAttendanceText } from "../../../lib/horizonte/team-attendance";
import { Button } from "../../ui";
/** Motivos del servidor que ayudan a quien revisa; los demás usan el mensaje general. */
const DECISION_ERROR:Record<string,string>={
 OVERTIME_ALREADY_DECIDED:"Esta solicitud ya tiene una decisión. Actualiza la página.",
 OVERTIME_REVIEWER_ALREADY_ACTED:"Cada nivel debe aprobarlo una persona distinta.",
 OVERTIME_DISTINCT_APPROVER_REQUIRED:"Cada nivel debe aprobarlo una persona distinta.",
 OVERTIME_REPEATED_APPROVER:"Cada nivel debe aprobarlo una persona distinta.",
 OVERTIME_NOT_ASSIGNED:"Esta solicitud no está asignada a ti.",
 OVERTIME_REVIEWER_FORBIDDEN:"Esta solicitud no está asignada a ti.",
 OVERTIME_SELF_APPROVAL_FORBIDDEN:"No puedes aprobar tu propia solicitud.",
 OVERTIME_NO_DISTINCT_HR_APPROVER:"No hay otra persona de Recursos Humanos que pueda aprobar esta solicitud."
};
export type OvertimeInboxItem={
 id:string;employeeId:string;employeeName:string;workDate:string;minutes:number;reason:string;
 stage:number;createdAt:string;
};
export function OvertimeInbox({organizationId,items,canEdit}:{organizationId:string;items:OvertimeInboxItem[];canEdit:boolean}){
 const router=useRouter();
 const t = teamAttendanceText(useLanguage().locale);
 const [busy,setBusy]=useState<string|null>(null),[error,setError]=useState("");
 async function decide(id:string,decision:"APPROVE"|"REJECT"){
  const reason=decision==="REJECT"?window.prompt("Motivo del rechazo (al menos 5 caracteres)")??"":"";
  if(decision==="REJECT"&&reason.trim().length<5)return;
  setBusy(id);setError("");
  const result=await postJson("/api/v1/overtime/requests/"+id+"/decision",{
   organizationId,decision,reason,idempotencyKey:crypto.randomUUID()
  });
  setBusy(null);
  if(!result.ok){setError(t(DECISION_ERROR[String(result.data?.detail)]??explain(result.code)));return;}
  router.refresh();
 }
 return <section className={s.panel} aria-labelledby="ot-inbox">
  <h2 id="ot-inbox">{t("Inbox · Solicitudes de tiempo extra")} ({items.length})</h2>
  <p className={s.muted}>{t("Solo puedes resolver etapas asignadas a ti. El segundo y tercer aprobador reciben la solicitud después de la autorización anterior.")}</p>
  {!items.length?<p className={s.empty}>{t("No tienes solicitudes de horas extra pendientes.")}</p>:
   <ul className={s.list}>{items.map(i=><li key={i.id}>
    <div><p className={s.name}>{i.employeeName} · {i.workDate} · {(i.minutes/60).toFixed(2)} h</p>
     <p className={s.muted}>{t("Nivel {x}", { x: i.stage })} · {i.reason}</p></div>
    {canEdit?<span className={s.row}><Button onClick={()=>decide(i.id,"APPROVE")} disabled={busy===i.id}>{t("Aprobar")}</Button>
      <Button variant="secondary" onClick={()=>decide(i.id,"REJECT")} disabled={busy===i.id}>{t("Rechazar")}</Button></span>:<span className={s.muted}>{t("Solo consulta")}</span>}
   </li>)}</ul>}
  {error&&<p role="alert" className={s.bad}>{error}</p>}
 </section>;
}
