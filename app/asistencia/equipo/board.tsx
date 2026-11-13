"use client";
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { explain, postJson } from "../api";
import { createPeriod } from "./actions";
import s from "../asistencia.module.css";

type Item = { id: string; who: string; self: boolean; label: string; severity: string; at: string; blocks: boolean; detail: string };
const RES = [["EXCUSED", "Justificar"], ["APPROVED_PAID", "Aprobar y pagar"], ["APPROVED_UNPAID", "Aprobar sin pago"], ["REJECTED", "Rechazar"]] as const;

/** Resolución individual o en lote de anomalías. */
export function ExceptionsBoard({ organizationId, items }: { organizationId: string; items: Item[] }) {
  const router = useRouter();
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [res, setRes] = useState("EXCUSED");
  const [comment, setComment] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const selectable = items.filter(i => !i.self);
  const applying = useRef(false);
  if (!items.length) return <p className={s.empty}>No hay anomalías pendientes.</p>;
  const toggle = (id: string) => setSel(x => { const n = new Set(x); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  async function apply() {
    if (applying.current) return;
    applying.current = true;
    try {
    setBusy(true); setMsg(null);
    const r = await postJson<{ results: { status: string }[] }>("/api/v1/exceptions/resolve-batch", { organizationId, ids: [...sel], resolution: res, comment: comment || undefined });
    if (!r.ok) return setMsg({ ok: false, text: explain(r.code) });
    const done = r.data.results.filter(x => x.status === "RESOLVED").length;
    setMsg({ ok: true, text: `${done} de ${sel.size} resueltas.` }); setSel(new Set()); setComment(""); router.refresh();
    } finally { applying.current = false; setBusy(false); }
  }
  return (
    <div className={s.form}>
      <div className={s.row}>
        <label><input type="checkbox" checked={sel.size > 0 && sel.size === selectable.length} onChange={e => setSel(e.target.checked ? new Set(selectable.map(i => i.id)) : new Set())} /> Seleccionar todas</label>
        <select className={s.input} value={res} onChange={e => setRes(e.target.value)} aria-label="Resolución">{RES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
        <input className={s.input} placeholder={res === "REJECTED" || res === "APPROVED_UNPAID" ? "Comentario (obligatorio)" : "Comentario (opcional)"} value={comment} maxLength={2000} onChange={e => setComment(e.target.value)} />
        <button className={s.btn} disabled={busy || sel.size === 0} onClick={apply}>{busy ? "Aplicando…" : `Aplicar a ${sel.size}`}</button>
      </div>
      <ul className={s.list}>{items.map(i => (
        <li key={i.id}>
          <label style={{ display: "flex", gap: 10, alignItems: "flex-start" }}>
            <input type="checkbox" disabled={i.self} checked={sel.has(i.id)} onChange={() => toggle(i.id)} />
            <span><span className={`${s.name} ${s["sev" + i.severity]}`}>{i.label}</span> <span className={s.muted}>· {i.who}</span><br /><span className={s.muted}>{i.at}{i.detail ? ` · ${i.detail}` : ""}{i.self ? " · tuya: la revisa otro supervisor" : ""}</span></span>
          </label>
          {i.blocks && <span className={`${s.badge} ${s.sevHIGH}`}>Bloquea aprobación</span>}
        </li>))}</ul>
      {msg && <p role="status" className={msg.ok ? s.ok : s.bad}>{msg.text}</p>}
    </div>
  );
}

export function CorrectionReview({ organizationId, id }: { organizationId: string; id: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const reviewing = useRef(false);
  async function act(decision: "APPROVE" | "REJECT") {
    if (reviewing.current) return;
    reviewing.current = true;
    try {
    const comment = decision === "REJECT" ? window.prompt("Motivo del rechazo") ?? undefined : undefined;
    if (decision === "REJECT" && !comment) return;
    setBusy(true); setErr(null);
    const r = await postJson(`/api/v1/punches/correction-request/${id}/review`, { organizationId, decision, comment });
    if (!r.ok) return setErr(explain(r.code));
    router.refresh();
    } finally { reviewing.current = false; setBusy(false); }
  }
  return <span className={s.row}><button className={s.btn} disabled={busy} onClick={() => act("APPROVE")}>Aprobar</button><button className={s.btnGhost} disabled={busy} onClick={() => act("REJECT")}>Rechazar</button>{err && <span role="alert" className={s.bad}>{err}</span>}</span>;
}

export function PeriodLock({ organizationId, periodId, resume }: { organizationId: string; periodId: string; resume: boolean }) {
  const router = useRouter();
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [csv, setCsv] = useState<string | null>(null);
  const locking = useRef(false);
  async function lock() {
    if (locking.current) return;
    locking.current = true;
    try {
    if (!window.confirm("Cerrar el periodo es definitivo: después solo habrá ajustes retroactivos. ¿Continuar?")) return;
    setBusy(true); setMsg(null);
    const r = await postJson<{ csv: string; employees: number }>(`/api/v1/payroll-periods/${periodId}/lock`, { organizationId, overrideReason: reason.trim() || undefined });
    if (!r.ok) {
      const d = r.data ?? {};
      return setMsg({ ok: false, text: r.code === "PENDING_ITEMS" ? `${d.pendingExceptions} anomalías pendientes y ${d.unsignedEmployees} empleados sin aprobar. Resuélvelas o escribe un motivo para cerrar de todos modos.` : explain(r.code) });
    }
    setCsv(r.data.csv); setMsg({ ok: true, text: `Periodo cerrado y exportado (${r.data.employees} empleados).` }); router.refresh();
    } finally { locking.current = false; setBusy(false); }
  }
  const download = () => { if (!csv) return; const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" })); const a = document.createElement("a"); a.href = url; a.download = `nomina-${periodId}.csv`; a.click(); URL.revokeObjectURL(url); };
  return (
    <div className={s.form} style={{ marginTop: 14 }}>
      {!resume && <input className={s.input} placeholder="Motivo para cerrar con pendientes (opcional, ≥10 caracteres)" maxLength={500} value={reason} onChange={e => setReason(e.target.value)} />}
      <div className={s.row}>
        <button className={s.btn} disabled={busy} onClick={lock}>{busy ? "Cerrando…" : resume ? "Reintentar exportación" : "Cerrar periodo y exportar"}</button>
        {csv && <button className={s.btnGhost} onClick={download}>Descargar CSV</button>}
      </div>
      {msg && <p role="status" className={msg.ok ? s.ok : s.bad}>{msg.text}</p>}
    </div>
  );
}

export function PeriodForm({ organizationId }: { organizationId: string }) {
  const [f, setF] = useState({ starts: "", ends: "", pay: "" });
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const creating = useRef(false);
  async function submit(e: React.FormEvent) {
    e.preventDefault(); if (creating.current) return;
    creating.current = true;
    try {
    setBusy(true);
    const r = await createPeriod(organizationId, f.starts, f.ends, f.pay || null);
    setMsg(r.ok ? { ok: true, text: "Periodo creado." } : { ok: false, text: r.error });
    if (r.ok) setF({ starts: "", ends: "", pay: "" });
    } finally { creating.current = false; setBusy(false); }
  }
  return (
    <form className={s.row} style={{ marginTop: 16 }} onSubmit={submit}>
      <span className={s.muted}>Nuevo periodo:</span>
      <input className={s.input} type="date" required aria-label="Inicio" value={f.starts} onChange={e => setF({ ...f, starts: e.target.value })} />
      <input className={s.input} type="date" required aria-label="Fin" value={f.ends} onChange={e => setF({ ...f, ends: e.target.value })} />
      <input className={s.input} type="date" aria-label="Fecha de pago" value={f.pay} onChange={e => setF({ ...f, pay: e.target.value })} />
      <button className={s.btnGhost} disabled={busy}>Crear</button>
      {msg && <span role="status" className={msg.ok ? s.ok : s.bad}>{msg.text}</span>}
    </form>
  );
}
