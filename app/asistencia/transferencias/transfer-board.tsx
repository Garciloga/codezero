"use client";
import LocalizedClient from "../../components/localization/client";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { MAX_TRANSFER_BATCH, TRANSFER_MESSAGES, validTransferRequest } from "../../../lib/workforce/transfers.mjs";
import s from "../asistencia.module.css";
import { Button, Checkbox, DatePicker, RadioGroup, Select, TextField } from "../../ui";

export type TransferEmployee = { id: string; display_name: string; employee_number: string; branch_id: string | null; department_id: string | null };
export type TransferRow = { id: string; employeeId: string; status: string; fromBranchId: string | null; fromDepartmentId: string | null; comment: string | null; selfApproved: boolean; revertSkipped: boolean };
export type TransferBatch = { batchId: string; kind: string; effectiveOn: string; endsOn: string | null; reason: string; toBranchId: string | null; toDepartmentId: string | null; createdAt: string; mine: boolean; rows: TransferRow[] };
export type TransferLog = { id: number; employee_id: string; from_branch_id: string | null; to_branch_id: string | null; from_department_id: string | null; to_department_id: string | null; source: string; changed_at: string };

const STATUS: Record<string, string> = { PENDING: "Pendiente de aprobación", APPROVED: "Aprobada, programada", REJECTED: "Rechazada", CANCELLED: "Cancelada", APPLIED: "Aplicada", ENDED: "Temporal terminada" };
const SOURCE: Record<string, string> = { TRANSFER: "Transferencia", TRANSFER_END: "Fin de temporal", DIRECT: "Cambio directo" };
const day = (d: string | null) => d ? new Date(d + "T12:00:00Z").toLocaleDateString("es-MX", { dateStyle: "medium", timeZone: "UTC" }) : "—";
const today = () => new Date().toISOString().slice(0, 10);

export function TransferBoard({ organizationId, canDecide, employees, branches, allBranches, departments, names, batches, log }: {
  organizationId: string; canDecide: boolean; employees: TransferEmployee[]; branches: { id: string; name: string }[];
  allBranches: Record<string, string>; departments: Record<string, string>; names: Record<string, string>; batches: TransferBatch[]; log: TransferLog[];
}) {
  const router = useRouter();
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [filter, setFilter] = useState("");
  const [form, setForm] = useState({ toBranchId: "", toDepartmentId: "", kind: "PERMANENT", effectiveOn: today(), endsOn: "", reason: "" });
  const [comments, setComments] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const place = (b: string | null, d: string | null) => [b ? allBranches[b] ?? "Sucursal" : "Sin sucursal", d ? departments[d] ?? "Departamento" : "Sin departamento"].join(" · ");
  const visible = useMemo(() => employees.filter(e => (e.display_name + " " + e.employee_number).toLowerCase().includes(filter.toLowerCase())).slice(0, 200), [employees, filter]);
  const toggle = (id: string) => setSelected(prev => { const n = new Set(prev); if (n.has(id)) n.delete(id); else if (n.size < MAX_TRANSFER_BATCH) n.add(id); return n; });

  async function post(payload: Record<string, unknown>, ok: string) {
    setBusy(true); setMsg(null);
    try {
      const r = await fetch("/api/v1/workforce/transfers", { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ organizationId, ...payload }) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) { setMsg({ ok: false, text: TRANSFER_MESSAGES[d.error] ?? TRANSFER_MESSAGES.FAILED }); return false; }
      setMsg({ ok: true, text: ok }); router.refresh(); return true;
    } catch { setMsg({ ok: false, text: "Sin conexión. Intenta de nuevo." }); return false; }
    finally { setBusy(false); }
  }
  async function submit() {
    const body = { employeeIds: [...selected], ...form, toBranchId: form.toBranchId || null, toDepartmentId: form.toDepartmentId || null, endsOn: form.kind === "TEMPORARY" ? form.endsOn : null };
    const v = validTransferRequest(body);
    if (!v.ok) { setMsg({ ok: false, text: TRANSFER_MESSAGES[v.error] ?? TRANSFER_MESSAGES.FAILED }); return; }
    if (await post({ action: "request", ...body }, `Solicitud enviada para ${selected.size} persona(s). Queda pendiente de aprobación.`)) setSelected(new Set());
  }
  const decide = (b: TransferBatch, decision: "APPROVE" | "REJECT" | "CANCEL") =>
    post({ action: "decide", batchId: b.batchId, decision, comment: comments[b.batchId] ?? null },
      decision === "APPROVE" ? "Transferencia aprobada. Si ya entró en vigor, se aplicó; si es futura, se aplicará en su fecha." : decision === "REJECT" ? "Transferencia rechazada." : "Transferencia cancelada.");

  return <LocalizedClient><>
    {msg && <p role={msg.ok ? "status" : "alert"} className={msg.ok ? s.ok : s.bad}>{msg.text}</p>}
    <section className={s.panel} aria-labelledby="nueva-transferencia">
      <h2 id="nueva-transferencia">Nueva transferencia</h2>
      <p className={s.muted}>Marca hasta {MAX_TRANSFER_BATCH} personas. Todas irán al mismo destino con las mismas fechas.</p>
      <TextField label="Buscar persona" value={filter} onChange={e=>setFilter(e)} maxLength={80} />
      <ul className={s.list} style={{ maxHeight: 320, overflow: "auto" }}>{visible.map(e => <li key={e.id}>
        <Checkbox isSelected={selected.has(e.id)} onChange={() => toggle(e.id)}>{e.display_name} ({e.employee_number})</Checkbox>
        <span className={s.muted}>{place(e.branch_id, e.department_id)}</span>
      </li>)}</ul>
      <div className={s.row}>
        <Button variant="secondary" disabled={busy || visible.length === 0} onClick={() => setSelected(prev => { const n = new Set(prev); for (const e of visible) { if (n.size >= MAX_TRANSFER_BATCH) break; n.add(e.id); } return n; })}>Seleccionar visibles</Button>
        <Button variant="secondary" disabled={busy || selected.size === 0} onClick={() => setSelected(new Set())}>Quitar selección</Button>
      </div>
      <p className={s.muted}>{selected.size} seleccionada(s){employees.length > visible.length ? ` · se muestran ${visible.length} de ${employees.length}; usa la búsqueda` : ""}.</p>
      <div className={s.form}>
        <Select label="Sucursal de destino" value={String(form.toBranchId)} onChange={e=>setForm({ ...form, toBranchId: e })} options={[{ id: String(""), label: "Sin cambio" }, ...branches.map((b) => ({ id: String(b.id), label: b.name }))]} />
        <Select label="Departamento de destino" value={String(form.toDepartmentId)} onChange={e=>setForm({ ...form, toDepartmentId: e })} options={[{ id: String(""), label: "Sin cambio" }, ...Object.entries(departments).map(([id, name]) => ({ id: String(id), label: name }))]} />
        <RadioGroup label="Tipo" orientation="horizontal" name="kind" value={form.kind} onChange={kind => setForm({ ...form, kind: kind as typeof form.kind })}
          options={[{ id: "PERMANENT", label: "Permanente" }, { id: "TEMPORARY", label: "Temporal" }]} />
        <DatePicker label="Fecha de inicio" valueText={form.effectiveOn} onTextChange={e=>setForm({ ...form, effectiveOn: e })}  />
        {form.kind === "TEMPORARY" && <label>Último día de la temporal <input type="date" value={form.endsOn} min={form.effectiveOn} onChange={e => setForm({ ...form, endsOn: e.target.value })} /></label>}
        <TextField label="Motivo" value={form.reason} onChange={e=>setForm({ ...form, reason: e })} maxLength={500} placeholder="Ej. apertura de sucursal, cobertura temporal" />
        <Button disabled={busy || selected.size === 0} onClick={() => void submit()}>Solicitar transferencia</Button>
      </div>
    </section>

    <section className={s.panel} aria-labelledby="solicitudes">
      <h2 id="solicitudes">Solicitudes</h2>
      {batches.length === 0 ? <p className={s.empty}>Aún no hay transferencias.</p> : <ul className={s.list}>{batches.map(b => {
        const pending = b.rows.some(r => r.status === "PENDING"), cancellable = b.rows.some(r => r.status === "PENDING" || r.status === "APPROVED");
        return <li key={b.batchId} style={{ display: "block" }}>
          <p className={s.name}>{b.rows.length} persona(s) → {place(b.toBranchId, b.toDepartmentId)} · {b.kind === "TEMPORARY" ? `Temporal del ${day(b.effectiveOn)} al ${day(b.endsOn)}` : `Permanente desde ${day(b.effectiveOn)}`}</p>
          <p className={s.muted}>Motivo: {b.reason}</p>
          <ul>{b.rows.map(r => <li key={r.id}>{names[r.employeeId] ?? "Persona"} · desde {place(r.fromBranchId, r.fromDepartmentId)} · <strong>{STATUS[r.status] ?? r.status}</strong>{r.selfApproved ? " · aprobada por la única persona administradora" : ""}{r.revertSkipped ? " · no se regresó al origen porque su asignación cambió durante la temporal" : ""}{r.comment ? ` · ${r.comment}` : ""}</li>)}</ul>
          {canDecide && cancellable && <div className={s.row}>
            <input aria-label="Comentario de la decisión" placeholder={pending ? "Comentario (obligatorio para rechazar)" : "Comentario"} maxLength={500} value={comments[b.batchId] ?? ""} onChange={e => setComments({ ...comments, [b.batchId]: e.target.value })} />
            {pending && <Button disabled={busy} onClick={() => void decide(b, "APPROVE")}>Aprobar</Button>}
            {pending && <Button variant="secondary" disabled={busy} onClick={() => void decide(b, "REJECT")}>Rechazar</Button>}
            <Button variant="secondary" disabled={busy} onClick={() => void decide(b, "CANCEL")}>Cancelar</Button>
          </div>}
          {!canDecide && pending && <p className={s.muted}>Un responsable o administrador de la empresa debe aprobarla.</p>}
        </li>;
      })}</ul>}
    </section>

    <section className={s.panel} aria-labelledby="historial-centros">
      <h2 id="historial-centros">Historial de asignaciones</h2>
      <p className={s.muted}>Cada cambio de sucursal o departamento queda registrado y no se puede editar ni borrar, incluidos los cambios hechos fuera de una transferencia.</p>
      {log.length === 0 ? <p className={s.empty}>Sin cambios registrados.</p> : <ul className={s.list}>{log.map(l => <li key={l.id}>
        <span>{names[l.employee_id] ?? "Persona"}: {place(l.from_branch_id, l.from_department_id)} → {place(l.to_branch_id, l.to_department_id)}</span>
        <span className={s.muted}>{SOURCE[l.source] ?? l.source} · {new Date(l.changed_at).toLocaleString("es-MX", { dateStyle: "medium", timeStyle: "short" })}</span>
      </li>)}</ul>}
    </section>
  </></LocalizedClient>;
}
