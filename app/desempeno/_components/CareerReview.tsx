"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useLanguage } from "../../components/localization/provider";
import { performanceText } from "../../../lib/perf/i18n";
import { Button, Checkbox, TextArea } from "../../ui";
import { proposeCareer, reviewCareer } from "../actions";
import s from "../desempeno.module.css";

function useRun() {
  const { locale } = useLanguage();
  const t = (v: string) => performanceText(locale, v);
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  const run = (fn: () => Promise<{ ok: boolean; error?: string }>, after?: () => void) => {
    if (pending) return;
    start(async () => {
      setError("");
      const r = await fn();
      if (!r.ok) { setError(r.error ?? t("No se pudo completar la acción.")); return; }
      after?.(); router.refresh();
    });
  };
  return { t, pending, run, err: error && <p role="alert" className={s.bad}>{error}</p> };
}

/** Guarda el análisis como propuesta: no cambia el puesto de nadie; queda pendiente de revisión humana. */
export function ProposeCareer({ orgId, subjectId, target }: { orgId: string; subjectId: string; target: string }) {
  const { t, pending, run, err } = useRun();
  return <div>{err}<Button size="sm" loading={pending} disabled={pending} onClick={() => run(() => proposeCareer(orgId, subjectId, target))}>{t("Guardar como propuesta para revisión")}</Button></div>;
}

/** Revisión humana obligatoria (líder o RR. HH.): decisión + justificación; aceptar puede crear un plan de carrera en borrador. */
export function ReviewCareer({ subjectId, recId, targetLabel }: { subjectId: string; recId: string; targetLabel: string }) {
  const { t, pending, run, err } = useRun();
  const [note, setNote] = useState("");
  const [plan, setPlan] = useState(true);
  const ok = note.trim().length >= 3;
  return <div className={s.stack}>
    {err}
    <TextArea label={t("Justificación de la decisión")} value={note} onChange={setNote} maxLength={1000} isRequired />
    <Checkbox isSelected={plan} onChange={setPlan}>{t("Al aceptar, crear un plan de carrera en borrador con las brechas")}</Checkbox>
    <div className={s.rowActions}>
      <Button size="sm" loading={pending} disabled={pending || !ok} onClick={() => run(() => reviewCareer(subjectId, recId, "accepted", note, plan, targetLabel), () => setNote(""))}>{t("Aceptar recomendación")}</Button>
      <Button size="sm" variant="secondary" disabled={pending || !ok} onClick={() => run(() => reviewCareer(subjectId, recId, "rejected", note, false), () => setNote(""))}>{t("Rechazar")}</Button>
    </div>
  </div>;
}
