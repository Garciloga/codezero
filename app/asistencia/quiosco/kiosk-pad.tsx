"use client";
import LocalizedClient from "../../components/localization/client";
import { useRef, useState } from "react";
import { staffMessage } from "../../../lib/workforce/staff-without-email.mjs";
import s from "../asistencia.module.css";

const ACTIONS = [
  { type: "CLOCK_IN", label: "Entrada" }, { type: "BREAK_START", label: "Inicio de comida", breakKind: "UNPAID_MEAL" },
  { type: "BREAK_END", label: "Fin de comida" }, { type: "CLOCK_OUT", label: "Salida" },
] as const;
const DONE: Record<string, string> = { CLOCK_IN: "Entrada registrada", BREAK_START: "Inicio de comida registrado", BREAK_END: "Fin de comida registrado", CLOCK_OUT: "Salida registrada" };
const REJECT: Record<string, string> = {
  CLOCK_IN_TOO_EARLY: "Aún es muy temprano para tu entrada.", REST_PERIOD_NOT_MET: "Aún no se cumple tu descanso mínimo entre jornadas.",
  REST_PERIOD_VIOLATION_BETWEEN_SHIFTS: "Aún no se cumple tu descanso mínimo entre jornadas.", BREAK_LOCKOUT_ACTIVE: "Tu comida aún no cumple el tiempo mínimo.",
  GPS_REQUIRED: "Tu empresa exige ubicación para esta entrada; usa tu propio dispositivo.", OUTSIDE_GEOFENCE: "El quiosco está fuera de la zona permitida.",
  IP_NOT_AUTHORIZED: "Este quiosco no está en una red autorizada.", WIFI_NOT_AUTHORIZED: "Este quiosco no está en una red autorizada.",
};
const id = () => (crypto.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(16).slice(2)}`).replace(/[^A-Za-z0-9_-]/g, "");

export function KioskPad({ organizationId, timeZone }: { organizationId: string; timeZone: string }) {
  const [number, setNumber] = useState("");
  const [pin, setPin] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const numberRef = useRef<HTMLInputElement>(null);

  async function punch(action: (typeof ACTIONS)[number]) {
    if (!number.trim() || !/^\d{6}$/.test(pin)) { setMsg({ ok: false, text: "Escribe tu número de empleado y tu PIN de 6 dígitos." }); return; }
    setBusy(true); setMsg(null);
    const now = new Date();
    const p = { clientPunchId: "kiosk-" + id(), type: action.type, recordedAtUtc: now.toISOString(), timezoneOffsetMinutes: -now.getTimezoneOffset(), ianaTimezone: Intl.DateTimeFormat().resolvedOptions().timeZone || timeZone, ...("breakKind" in action ? { breakKind: action.breakKind } : {}) };
    try {
      const r = await fetch("/api/v1/punches", { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ organizationId, kiosk: { employeeNumber: number.trim(), pin }, isOfflineSync: false, punches: [p] }) });
      const d = await r.json().catch(() => ({}));
      if (d.error === "PUNCH_BATCH_BUSY") { setMsg({ ok: false, text: "Se está registrando otra marca tuya. Espera unos segundos y vuelve a checar." }); return; }
      if (!r.ok) { setMsg({ ok: false, text: d.error === "EMPLOYEE_INACTIVE" ? "Tu ficha está inactiva. Avisa a tu responsable." : String(d.error ?? "").startsWith("PRESENCE_") ? "Tu empresa exige verificar presencia para esta entrada." : staffMessage(d.error) }); return; }
      const res = (d.results ?? [])[0];
      if (res?.status === "ACCEPTED" || res?.status === "DUPLICATE") setMsg({ ok: true, text: `${DONE[action.type]} · ${now.toLocaleTimeString("es-MX", { timeStyle: "short", timeZone })}` });
      else setMsg({ ok: false, text: REJECT[res?.code] ?? "No se registró. Avisa a tu responsable." });
    } catch { setMsg({ ok: false, text: "Sin conexión. Este quiosco necesita internet." }); }
    finally { setBusy(false); setPin(""); setNumber(""); numberRef.current?.focus(); }
  }

  return <LocalizedClient><section className={s.panel} aria-labelledby="checar-quiosco">
    <h2 id="checar-quiosco">Checar</h2>
    <div className={s.form}>
      <label>Número de empleado <input ref={numberRef} value={number} onChange={e => setNumber(e.target.value)} maxLength={40} autoComplete="off" autoFocus /></label>
      <label>PIN <input type="password" inputMode="numeric" value={pin} onChange={e => setPin(e.target.value.replace(/\D/g, "").slice(0, 6))} maxLength={6} autoComplete="off" /></label>
      <div className={s.row}>{ACTIONS.map(a => <button key={a.type} className={a.type === "CLOCK_IN" || a.type === "CLOCK_OUT" ? s.btn : s.btnGhost} type="button" disabled={busy} onClick={() => void punch(a)}>{a.label}</button>)}</div>
    </div>
    {msg && <p role={msg.ok ? "status" : "alert"} aria-live="assertive" className={msg.ok ? s.ok : s.bad}>{msg.text}</p>}
    <p className={s.muted}>Tras cada registro se borran el número y el PIN. Cinco PIN incorrectos seguidos bloquean a esa persona 15 minutos.</p>
  </section></LocalizedClient>;
}
