"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { SCREENING_SOURCE_LABELS, SCREENING_STATE_LABELS } from "../../../lib/screening/feature";
import { finalizeScreeningCase, updateScreeningCheck } from "../actions";
import s from "../screening.module.css";

export function CheckEditor(props: { caseId: string; type: string; state: string; source: string | null; summary: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [open, setOpen] = useState(false);
  const [state, setState] = useState(props.state);
  const [source, setSource] = useState(props.source ?? "");
  const [summary, setSummary] = useState(props.summary);
  const [error, setError] = useState("");
  if (!open) return <button className={s.ghost} type="button" onClick={() => setOpen(true)}>Actualizar</button>;
  return <form className={s.form} onSubmit={e => { e.preventDefault(); setError("");
    start(async () => {
      const r = await updateScreeningCheck({ caseId: props.caseId, type: props.type, state, source: source || null, summary });
      if (!r.ok) { setError(r.error); return; }
      setOpen(false); router.refresh();
    }); }}>
    <label>Estado<select className={s.input} value={state} onChange={e => setState(e.target.value)}>
      {Object.entries(SCREENING_STATE_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
    <label>Fuente<select className={s.input} value={source} onChange={e => setSource(e.target.value)}>
      <option value="">Sin fuente</option>
      {Object.entries(SCREENING_SOURCE_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
    <label>Resumen (sin copiar datos completos de documentos)<input className={s.input} maxLength={400} value={summary} onChange={e => setSummary(e.target.value)} /></label>
    <button className={s.btn} type="submit" disabled={pending}>Guardar</button>
    {error && <p role="alert" className={s.err}>{error}</p>}
  </form>;
}

export function FinalizeButton({ caseId }: { caseId: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  return <div>
    <button className={s.btn} type="button" disabled={pending} onClick={() => { setError("");
      start(async () => { const r = await finalizeScreeningCase(caseId); if (!r.ok) { setError(r.error); return; } router.refresh(); }); }}>
      Finalizar revisión</button>
    {error && <p role="alert" className={s.err}>{error}</p>}
  </div>;
}
