"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { explain, postJson } from "./api";
import s from "./asistencia.module.css";

/** Firma (empleado) o aprobación (supervisor, con employeeId) de un periodo. */
export function SignPeriod({ organizationId, periodId, status, employeeId }: { organizationId: string; periodId: string; status: string; employeeId?: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const supervisor = Boolean(employeeId);
  const done = supervisor ? status === "SUPERVISOR_APPROVED" : status !== "PENDING" && status !== "DISPUTED";
  async function act(action: string) {
    let comment: string | undefined;
    if (action === "DISPUTE") { comment = window.prompt("¿Qué no coincide con tus horas?") ?? undefined; if (!comment) return; }
    setBusy(true); setErr(null);
    const r = await postJson(`/api/v1/payroll-periods/${periodId}/signoff`, { organizationId, action, employeeId, comment });
    setBusy(false);
    if (!r.ok) return setErr(explain(r.code));
    router.refresh();
  }
  if (done) return <span className={s.badge}>{status === "SUPERVISOR_APPROVED" ? "Aprobado" : "Firmado"}</span>;
  return (
    <span className={s.row}>
      {supervisor ? <button className={s.btn} disabled={busy} onClick={() => act("SUPERVISOR_APPROVE")}>Aprobar</button> : <>
        <button className={s.btn} disabled={busy} onClick={() => act("EMPLOYEE_SIGN")}>Firmar mis horas</button>
        <button className={s.btnGhost} disabled={busy} onClick={() => act("DISPUTE")}>No coinciden</button></>}
      {status === "DISPUTED" && <span className={s.bad}>Disputado</span>}
      {err && <span role="alert" className={s.bad}>{err}</span>}
    </span>
  );
}
