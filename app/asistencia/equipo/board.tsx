"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { explain, postJson } from "../api";
import { createPeriod } from "./actions";
import s from "../asistencia.module.css";
import { useLanguage } from "../../components/localization/provider";
import { teamAttendanceText } from "../../../lib/horizonte/team-attendance";
import { Button, Checkbox, DatePicker, Select, TextField } from "../../ui";

type Item = { id: string; who: string; self: boolean; label: string; severity: string; at: string; blocks: boolean; detail: string };
const RES = [["EXCUSED", "Justificar"], ["APPROVED_PAID", "Aprobar y pagar"], ["APPROVED_UNPAID", "Aprobar sin pago"], ["REJECTED", "Rechazar"]] as const;

/** Resolución individual o en lote de anomalías. */
export function ExceptionsBoard({ organizationId, items }: { organizationId: string; items: Item[] }) {
  const router = useRouter();
  const t = teamAttendanceText(useLanguage().locale);
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [res, setRes] = useState("EXCUSED");
  const [comment, setComment] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const selectable = items.filter(i => !i.self);
  if (!items.length) return <p className={s.empty}>{t("No hay anomalías pendientes.")}</p>;
  const toggle = (id: string) => setSel(x => { const n = new Set(x); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  async function apply() {
    setBusy(true); setMsg(null);
    const r = await postJson<{ results: { status: string }[] }>("/api/v1/exceptions/resolve-batch", { organizationId, ids: [...sel], resolution: res, comment: comment || undefined });
    setBusy(false);
    if (!r.ok) return setMsg({ ok: false, text: t(explain(r.code)) });
    const done = r.data.results.filter(x => x.status === "RESOLVED").length;
    setMsg({ ok: true, text: t("{x} de {y} resueltas.", { x: done, y: sel.size }) }); setSel(new Set()); setComment(""); router.refresh();
  }
  return (
    <div className={s.form}>
      <div className={s.row}>
        <Checkbox isSelected={sel.size > 0 && sel.size === selectable.length} onChange={e => setSel(e ? new Set(selectable.map(i => i.id)) : new Set())}>{t("Seleccionar todas")}</Checkbox>
        <Select label={t("Resolución")} labelHidden value={res} onChange={setRes} options={RES.map(([v, l]) => ({ id: v, label: t(l) }))} />
        <TextField label={t("Comentario")} labelHidden placeholder={res === "REJECTED" || res === "APPROVED_UNPAID" ? t("Comentario (obligatorio)") : t("Comentario (opcional)")} value={comment} maxLength={2000} onChange={setComment} />
        <Button onClick={apply} disabled={busy || sel.size === 0}>{busy ? t("Aplicando…") : t("Aplicar a {x}", { x: sel.size })}</Button>
      </div>
      <ul className={s.list}>{items.map(i => (
        <li key={i.id}>
          <Checkbox isDisabled={i.self} isSelected={sel.has(i.id)} onChange={() => toggle(i.id)}>
            <span><span className={`${s.name} ${s["sev" + i.severity]}`}>{i.label}</span> <span className={s.muted}>· {i.who}</span><br /><span className={s.muted}>{i.at}{i.detail ? ` · ${i.detail}` : ""}{i.self ? " · " + t("tuya: la revisa otro supervisor") : ""}</span></span>
          </Checkbox>
          {i.blocks && <span className={`${s.badge} ${s.sevHIGH}`}>{t("Bloquea aprobación")}</span>}
        </li>))}</ul>
      {msg && <p role="status" className={msg.ok ? s.ok : s.bad}>{msg.text}</p>}
    </div>
  );
}

export function CorrectionReview({ organizationId, id }: { organizationId: string; id: string }) {
  const router = useRouter();
  const t = teamAttendanceText(useLanguage().locale);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  async function act(decision: "APPROVE" | "REJECT") {
    const comment = decision === "REJECT" ? window.prompt("Motivo del rechazo") ?? undefined : undefined;
    if (decision === "REJECT" && !comment) return;
    setBusy(true); setErr(null);
    const r = await postJson(`/api/v1/punches/correction-request/${id}/review`, { organizationId, decision, comment });
    setBusy(false);
    if (!r.ok) return setErr(t(explain(r.code)));
    router.refresh();
  }
  return <span className={s.row}><Button onClick={() => act("APPROVE")} disabled={busy}>{t("Aprobar")}</Button><Button variant="secondary" onClick={() => act("REJECT")} disabled={busy}>{t("Rechazar")}</Button>{err && <span role="alert" className={s.bad}>{err}</span>}</span>;
}

export function PeriodLock({ organizationId, periodId, resume }: { organizationId: string; periodId: string; resume: boolean }) {
  const router = useRouter();
  const t = teamAttendanceText(useLanguage().locale);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [csv, setCsv] = useState<string | null>(null);
  async function lock() {
    if (!window.confirm(t("Cerrar el periodo es definitivo: después solo habrá ajustes retroactivos. ¿Continuar?"))) return;
    setBusy(true); setMsg(null);
    const r = await postJson<{ csv: string; employees: number }>(`/api/v1/payroll-periods/${periodId}/lock`, { organizationId, overrideReason: reason.trim() || undefined });
    setBusy(false);
    if (!r.ok) {
      const d = r.data ?? {};
      return setMsg({ ok: false, text: r.code === "PENDING_ITEMS" ? t("{x} anomalías pendientes y {y} empleados sin aprobar. Resuélvelas o escribe un motivo para cerrar de todos modos.", { x: Number(d.pendingExceptions), y: Number(d.unsignedEmployees) }) : t(explain(r.code)) });
    }
    setCsv(r.data.csv); setMsg({ ok: true, text: t("Periodo cerrado y exportado ({x} empleados).", { x: r.data.employees }) }); router.refresh();
  }
  const download = () => { if (!csv) return; const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" })); const a = document.createElement("a"); a.href = url; a.download = `nomina-${periodId}.csv`; a.click(); URL.revokeObjectURL(url); };
  return (
    <div className={s.form} style={{ marginTop: 14 }}>
      {!resume && <TextField label={t("Motivo para cerrar con pendientes")} mark="optional" hint={t("Mínimo 10 caracteres.")} maxLength={500} value={reason} onChange={setReason} />}
      <div className={s.row}>
        <Button onClick={lock} disabled={busy}>{busy ? t("Cerrando…") : resume ? t("Reintentar exportación") : t("Cerrar periodo y exportar")}</Button>
        {csv && <Button variant="secondary" onClick={download}>{t("Descargar CSV")}</Button>}
      </div>
      {msg && <p role="status" className={msg.ok ? s.ok : s.bad}>{msg.text}</p>}
    </div>
  );
}

export function PeriodForm({ organizationId }: { organizationId: string }) {
  const t = teamAttendanceText(useLanguage().locale);
  const [f, setF] = useState({ starts: "", ends: "", pay: "" });
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  async function submit(e: React.FormEvent) {
    e.preventDefault(); setBusy(true);
    const r = await createPeriod(organizationId, f.starts, f.ends, f.pay || null);
    setBusy(false); setMsg(r.ok ? { ok: true, text: t("Periodo creado.") } : { ok: false, text: t(r.error) });
    if (r.ok) setF({ starts: "", ends: "", pay: "" });
  }
  return (
    <form className={s.row} style={{ marginTop: 16 }} onSubmit={submit}>
      <span className={s.muted}>{t("Nuevo periodo:")}</span>
      <DatePicker label={t("Inicio")} mark="required" valueText={f.starts} onTextChange={starts => setF({ ...f, starts })} />
      <DatePicker label={t("Fin")} mark="required" valueText={f.ends} onTextChange={ends => setF({ ...f, ends })} />
      <DatePicker label={t("Fecha de pago")} mark="optional" valueText={f.pay} onTextChange={pay => setF({ ...f, pay })} />
      <Button variant="secondary" type="submit" disabled={busy}>{t("Crear")}</Button>
      {msg && <span role="status" className={msg.ok ? s.ok : s.bad}>{msg.text}</span>}
    </form>
  );
}
