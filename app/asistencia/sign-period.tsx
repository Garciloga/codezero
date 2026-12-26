"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { explain, postJson } from "./api";
import s from "./asistencia.module.css";
import { useLanguage } from "../components/localization/provider";
import { attendanceText } from "../../lib/horizonte/attendance-page";
import { Button } from "../ui";

/** Firma (empleado) o aprobación (supervisor, con employeeId) de un periodo. */
export function SignPeriod({ organizationId, periodId, status, employeeId }: { organizationId: string; periodId: string; status: string; employeeId?: string }) {
  const router = useRouter();
  const t = attendanceText(useLanguage().locale);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const supervisor = Boolean(employeeId);
  const done = status === "SUPERVISOR_APPROVED" || (!supervisor && status === "EMPLOYEE_SIGNED");
  async function act(action: string) {
    let comment: string | undefined;
    if (action === "DISPUTE") { comment = window.prompt(t("¿Qué no coincide con tus horas?")) ?? undefined; if (!comment) return; }
    if (action === "SUPERVISOR_REOPEN") {
      comment = window.prompt(t("Motivo para retirar la aprobación y permitir correcciones (mínimo 10 caracteres):")) ?? undefined;
      if (!comment || comment.trim().length < 10 || comment.length > 500) {
        setErr(t("Escribe un motivo de 10 a 500 caracteres para reabrir la hoja."));
        return;
      }
    }
    setBusy(true); setErr(null);
    const r = await postJson(`/api/v1/payroll-periods/${periodId}/signoff`, { organizationId, action, employeeId, comment });
    setBusy(false);
    if (!r.ok) return setErr(t(explain(r.code)));
    router.refresh();
  }
  if(done && supervisor) return <span className={s.row}>
    <span className={s.badge}>{t("Aprobado")}</span>
    <Button variant="secondary" size="sm" disabled={busy}
      onClick={()=>act("SUPERVISOR_REOPEN")}>{t("Reabrir con motivo")}</Button>
    {err&&<span role="alert" className={s.bad}>{err}</span>}
  </span>;
  if(done)return <span className={s.badge}>{status==="SUPERVISOR_APPROVED"?t("Aprobado"):t("Firmado")}</span>;
  if(supervisor&&status==="REJECTED")return <span className={s.bad}>{t("Reabierto · pendiente de nueva firma del empleado")}</span>;
  return (
    <span className={s.row}>
      {supervisor ? <Button size="sm" disabled={busy} onClick={() => act("SUPERVISOR_APPROVE")}>{t("Aprobar")}</Button> : <>
        <Button size="sm" disabled={busy} onClick={() => act("EMPLOYEE_SIGN")}>{t("Firmar mis horas")}</Button>
        <Button variant="secondary" size="sm" disabled={busy} onClick={() => act("DISPUTE")}>{t("No coinciden")}</Button></>}
      {status === "DISPUTED" && <span className={s.bad}>{t("Disputado")}</span>}
      {status === "REJECTED" && !supervisor && <span className={s.bad}>{t("Revisa tus horas y vuelve a firmar")}</span>}
      {err && <span role="alert" className={s.bad}>{err}</span>}
    </span>
  );
}
