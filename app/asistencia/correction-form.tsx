"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { explain, postJson } from "./api";
import s from "./asistencia.module.css";

const TYPES = [["CLOCK_IN", "Entrada"], ["BREAK_START", "Inicio de comida"], ["BREAK_END", "Fin de descanso"], ["CLOCK_OUT", "Salida"]] as const;
const REASONS = [["FORGOT_PUNCH", "Olvidé registrar"], ["DEVICE_FAILURE", "Falla del dispositivo"], ["NO_CONNECTIVITY", "Sin conexión"], ["WRONG_PROJECT", "Proyecto equivocado"], ["OTHER", "Otro"]] as const;

export function CorrectionForm({ organizationId, sessions }: { organizationId: string; sessions: { id: string; label: string }[] }) {
  const router = useRouter();
  const [f, setF] = useState({ type: "CLOCK_OUT", session: sessions[0]?.id ?? "", at: "", reason: "FORGOT_PUNCH", comment: "" });
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  async function submit(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setMsg(null);
    const r = await postJson<{ remainingThisMonth: number }>("/api/v1/punches/correction-request", {
      organizationId, type: f.type, workSessionId: f.type === "CLOCK_IN" ? undefined : f.session || undefined,
      breakKind: f.type === "BREAK_START" ? "UNPAID_MEAL" : undefined, requestedAtUtc: f.at ? new Date(f.at).toISOString() : "", reasonCode: f.reason, comment: f.comment || undefined,
    });
    setBusy(false);
    if (!r.ok) return setMsg({ ok: false, text: explain(r.code) });
    setMsg({ ok: true, text: `Solicitud enviada a tu supervisor. Te quedan ${r.data.remainingThisMonth} este mes.` });
    setF({ ...f, at: "", comment: "" }); router.refresh();
  }
  return (
    <form className={s.form} onSubmit={submit}>
      <label className={s.muted}>Marca que faltó
        <select className={s.input} value={f.type} onChange={e => setF({ ...f, type: e.target.value })}>{TYPES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
      {f.type !== "CLOCK_IN" && <label className={s.muted}>Jornada
        <select className={s.input} value={f.session} onChange={e => setF({ ...f, session: e.target.value })} required>{sessions.length ? sessions.map(x => <option key={x.id} value={x.id}>{x.label}</option>) : <option value="">Sin jornadas</option>}</select></label>}
      <label className={s.muted}>Fecha y hora real<input className={s.input} type="datetime-local" required value={f.at} onChange={e => setF({ ...f, at: e.target.value })} /></label>
      <label className={s.muted}>Motivo
        <select className={s.input} value={f.reason} onChange={e => setF({ ...f, reason: e.target.value })}>{REASONS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
      <textarea className={s.input} maxLength={1000} placeholder="Comentario (opcional)" value={f.comment} onChange={e => setF({ ...f, comment: e.target.value })} />
      <button className={s.btn} disabled={busy}>{busy ? "Enviando…" : "Solicitar corrección"}</button>
      {msg && <p role="status" className={msg.ok ? s.ok : s.bad}>{msg.text}</p>}
    </form>
  );
}
