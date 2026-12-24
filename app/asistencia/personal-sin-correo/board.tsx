"use client";
import LocalizedClient from "../../components/localization/client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { isAcceptablePin, parseStaffCsv, staffMessage, type StaffImportRow } from "../../../lib/workforce/staff-without-email.mjs";
import s from "../asistencia.module.css";
import { Button } from "../../ui";

type Staff = { id: string; number: string; name: string; active: boolean; hasPin: boolean; locked: boolean; lastUsed: string | null };
const TEMPLATE = "numero,nombre,sucursal,departamento,fecha de ingreso\nOP-001,Nombre Apellido,,,2026-12-01\n";

export function StaffWithoutEmailBoard({ organizationId, staff, members }: { organizationId: string; staff: Staff[]; members: { id: string; name: string }[] }) {
  const router = useRouter();
  const [rows, setRows] = useState<StaffImportRow[]>([]);
  const [errors, setErrors] = useState<{ line: number; error: string }[]>([]);
  const [pins, setPins] = useState<Record<string, string>>({});
  const [links, setLinks] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  async function post(payload: Record<string, unknown>, ok: string) {
    setBusy(true); setMsg(null);
    try {
      const r = await fetch("/api/v1/workforce/staff-without-email", { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ organizationId, ...payload }) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) { const detail = String(d.error ?? "").split(":")[1]; setMsg({ ok: false, text: staffMessage(d.error) + (detail ? ` (${detail})` : "") }); return false; }
      setMsg({ ok: true, text: ok }); router.refresh(); return true;
    } catch { setMsg({ ok: false, text: "Sin conexión. Intenta de nuevo." }); return false; }
    finally { setBusy(false); }
  }
  async function readFile(file: File | undefined) {
    setRows([]); setErrors([]); setMsg(null);
    if (!file) return;
    if (file.size > 1_000_000) { setErrors([{ line: 0, error: "TOO_MANY_ROWS" }]); return; }
    const parsed = parseStaffCsv(await file.text());
    setRows(parsed.rows); setErrors(parsed.errors);
  }
  const download = () => { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([TEMPLATE], { type: "text/csv" })); a.download = "personal-sin-correo.csv"; a.click(); URL.revokeObjectURL(a.href); };

  return <LocalizedClient><>
    {msg && <p role={msg.ok ? "status" : "alert"} className={msg.ok ? s.ok : s.bad}>{msg.text}</p>}
    <section className={s.panel} aria-labelledby="alta-masiva">
      <h2 id="alta-masiva">Alta masiva</h2>
      <p className={s.muted}>Sube un CSV con las columnas «numero» y «nombre» (y opcionalmente «sucursal» con su código, «departamento» y «fecha de ingreso» AAAA-MM-DD). Hasta 1000 filas; si una falla, no se da de alta ninguna. Desde Excel, guarda como «CSV UTF-8».</p>
      <div className={s.row}>
        <Button variant="secondary" onClick={download}>Descargar plantilla CSV</Button>
        <label>Archivo CSV <input type="file" accept=".csv,text/csv" onChange={e => void readFile(e.target.files?.[0])} /></label>
      </div>
      {errors.length > 0 && <ul className={s.bad}>{errors.slice(0, 20).map(e => <li key={e.line + e.error}>Fila {e.line}: {staffMessage(e.error)}</li>)}</ul>}
      {rows.length > 0 && errors.length === 0 && <p>{rows.length} persona(s) listas para dar de alta. <Button disabled={busy} onClick={() => void post({ action: "import", rows }, `${rows.length} ficha(s) creadas. Asigna un PIN a cada persona para que pueda checar.`).then(ok => ok && setRows([]))}>Dar de alta</Button></p>}
    </section>

    <section className={s.panel} aria-labelledby="fichas-sin-cuenta">
      <h2 id="fichas-sin-cuenta">Fichas sin cuenta ({staff.length})</h2>
      {staff.length === 0 ? <p className={s.empty}>No hay fichas sin cuenta.</p> : <ul className={s.list}>{staff.map(p => <li key={p.id} style={{ display: "block" }}>
        <p className={s.name}>{p.name} · {p.number}{!p.active ? " · inactiva" : ""}</p>
        <p className={s.muted}>{p.hasPin ? `PIN asignado${p.locked ? " · bloqueado por intentos fallidos" : ""}${p.lastUsed ? ` · último uso ${new Date(p.lastUsed).toLocaleString("es-MX", { dateStyle: "medium", timeStyle: "short" })}` : ""}` : "Sin PIN: aún no puede checar en el quiosco."}</p>
        {p.active && <div className={s.row}>
          <input aria-label={`PIN de 6 dígitos para ${p.name}`} inputMode="numeric" autoComplete="off" maxLength={6} placeholder="PIN de 6 dígitos" value={pins[p.id] ?? ""} onChange={e => setPins({ ...pins, [p.id]: e.target.value.replace(/\D/g, "") })} />
          <Button variant="secondary" disabled={busy || !isAcceptablePin(pins[p.id] ?? "")} onClick={() => void post({ action: "set_pin", employeeId: p.id, pin: pins[p.id] }, `PIN de ${p.name} guardado. Entrégaselo en persona.`).then(ok => ok && setPins({ ...pins, [p.id]: "" }))}>{p.hasPin ? "Cambiar PIN" : "Asignar PIN"}</Button>
          <select aria-label={`Cuenta para vincular a ${p.name}`} value={links[p.id] ?? ""} onChange={e => setLinks({ ...links, [p.id]: e.target.value })}><option value="">Vincular con una cuenta…</option>{members.map(m => <option key={m.id} value={m.id}>{m.name}</option>)}</select>
          <Button variant="secondary" disabled={busy || !links[p.id]} onClick={() => void post({ action: "link", employeeId: p.id, userId: links[p.id] }, `${p.name} quedó vinculado a su cuenta; conserva su historial.`)}>Vincular cuenta</Button>
        </div>}
      </li>)}</ul>}
      <p className={s.muted}>Para vincular, la persona primero debe aceptar una invitación a la empresa. Solo aparecen cuentas activas que todavía no tienen ficha.</p>
    </section>
  </></LocalizedClient>;
}
