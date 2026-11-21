"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useLanguage } from "../../components/localization/provider";
import { peopleText } from "../../../lib/people-intelligence/i18n";
import { SCREENING_CHECK_STATES, SCREENING_EVIDENCE_SOURCES } from "../../../lib/screening/feature";
import { SOURCE_LABEL, STATE_LABEL } from "../../../lib/screening/labels";
import { updateScreeningCheck } from "../actions";
import s from "../../desempeno/desempeno.module.css";

export function CheckEditor({ caseId, type, state, source, summary }: { caseId: string; type: string; state: string; source: string; summary: string }) {
  const { locale } = useLanguage();
  const t = (v: string) => peopleText(locale, v);
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  if (!open) return <button type="button" className={s.btnGhost} onClick={() => setOpen(true)}>{t("Actualizar")}</button>;
  return (
    <form className={s.cycleForm} onSubmit={e => {
      e.preventDefault(); if (pending) return;
      const f = new FormData(e.currentTarget);
      start(async () => {
        setError("");
        const r = await updateScreeningCheck({ caseId, type, state: String(f.get("state")), source: String(f.get("source") ?? ""), summary: String(f.get("summary") ?? "") });
        if (!r.ok) { setError(t(r.error)); return; }
        setOpen(false); router.refresh();
      });
    }}>
      <label className={s.label}>{t("Estado")}
        <select className={s.input} name="state" defaultValue={state}>
          {SCREENING_CHECK_STATES.map(v => <option key={v} value={v}>{t(STATE_LABEL[v])}</option>)}
        </select>
      </label>
      <label className={s.label}>{t("Fuente de la evidencia")}
        <select className={s.input} name="source" defaultValue={source}>
          <option value="">{t("Sin fuente")}</option>
          {SCREENING_EVIDENCE_SOURCES.map(v => <option key={v} value={v}>{t(SOURCE_LABEL[v])}</option>)}
        </select>
      </label>
      <label className={s.label}>{t("Resumen (sin copiar datos sensibles completos)")}
        <textarea className={s.textarea} name="summary" maxLength={400} defaultValue={summary} />
      </label>
      <div className={s.actions}>
        <button type="submit" className={s.btn} disabled={pending}>{pending ? t("Guardando…") : t("Guardar")}</button>
        <button type="button" className={s.btnGhost} disabled={pending} onClick={() => setOpen(false)}>{t("Cancelar")}</button>
      </div>
      {error && <p role="alert" className={s.bad}>{error}</p>}
    </form>
  );
}
