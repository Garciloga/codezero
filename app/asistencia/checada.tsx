"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import LineIcon from "../components/line-icon";
import { explain } from "./api";
import s from "./asistencia.module.css";

type Alert = { code: string; severity: "INFO" | "WARNING" | "CRITICAL"; message: string };
type Status = { state: string; timerSeconds: number; workedMinutesSoFar: number; alerts: Alert[]; shift: { startUtc: string; endUtc: string } | null; rules: { breaks: { code: string; kind: string }[] } };
type Punch = Record<string, unknown> & { clientPunchId: string; type: string };

const STATE_LABEL: Record<string, string> = { OUT_OF_SHIFT: "Fuera de turno", WORKING: "Trabajando", ON_BREAK: "En descanso", ON_MEAL: "En comida", COMPLETED: "Jornada terminada", AUTO_CLOSED_ANOMALY: "Cerrada automáticamente" };
const pad = (n: number) => String(n).padStart(2, "0");
const hms = (sec: number) => `${pad(Math.floor(sec / 3600))}:${pad(Math.floor((sec % 3600) / 60))}:${pad(sec % 60)}`;
// Identificador del arranque de esta pestaña + reloj monotónico (performance.now) para detectar relojes alterados.
const BOOT = typeof crypto !== "undefined" && "randomUUID" in crypto ? `web-${crypto.randomUUID()}` : `web-${Date.now()}`;
const read = (k: string): Punch[] => { try { const v = JSON.parse(localStorage.getItem(k) ?? "[]"); return Array.isArray(v) ? v : []; } catch { return []; } };
const write = (k: string, v: Punch[]) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* almacenamiento no disponible */ } };

async function position(): Promise<{ lat: number; lng: number; accuracyMeters: number } | null> {
  if (typeof navigator === "undefined" || !navigator.geolocation) return null;
  return new Promise(res => navigator.geolocation.getCurrentPosition(p => res({ lat: p.coords.latitude, lng: p.coords.longitude, accuracyMeters: Math.round(p.coords.accuracy) }), () => res(null), { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }));
}

export function Checada({ organizationId, compact = false, showTeam = false }: {
  organizationId: string; compact?: boolean; showTeam?: boolean
}) {
  const queueKey = `tt-queue:${organizationId}`;
  const [status, setStatus] = useState<Status | null>(null);
  const [seconds, setSeconds] = useState(0);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [queued, setQueued] = useState(0);
  const [attest, setAttest] = useState(false);
  const [presence,setPresence]=useState<{enabled:boolean;radiusMeters?:number}|null>(null);
  const [presenceCode,setPresenceCode]=useState("");
  const [ans, setAns] = useState({ tookAllBreaks: true, injuryOrIncident: false, workedOffClock: false, comment: "" });
  const flushing = useRef(false);

  useEffect(()=>{
    let active=true;
    void fetch("/api/v1/presence/me?organizationId="+encodeURIComponent(organizationId),{
      credentials:"same-origin",cache:"no-store"
    }).then(async r=>r.ok?r.json():{enabled:false})
      .then(d=>{if(active)setPresence(d);}).catch(()=>{});
    return()=>{active=false;};
  },[organizationId]);
  useEffect(()=>{
    const code=new URLSearchParams(window.location.hash.slice(1)).get("presence");
    if(code&&/^p1_[A-Za-z0-9_-]{16}$/.test(code)){
      setPresenceCode(code);
      window.history.replaceState(null,"",window.location.pathname+window.location.search);
    }
  },[organizationId]);
  const load = useCallback(async () => {
    try {
      const r = await fetch(`/api/v1/employees/me/shift-status?organizationId=${organizationId}`, { credentials: "same-origin", cache: "no-store" });
      if (!r.ok) return setMsg({ ok: false, text: explain((await r.json().catch(() => ({}))).error) });
      const d = await r.json() as Status; setStatus(d); setSeconds(d.timerSeconds);
    } catch { setMsg({ ok: false, text: "Sin conexión: mostramos tu último estado conocido." }); }
  }, [organizationId]);

  const send = useCallback(async (punches: Punch[], offline: boolean) => {
    const r = await fetch("/api/v1/punches", { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ organizationId, isOfflineSync: offline, deviceBootId: BOOT, deviceUptimeAtSendMs: Math.round(performance.now()), punches }) });
    const d = await r.json().catch(() => ({}));
    return { ok: r.ok, d };
  }, [organizationId]);

  const flush = useCallback(async () => {
    if (flushing.current) return; const q = read(queueKey); setQueued(q.length); if (!q.length || !navigator.onLine) return;
    flushing.current = true;
    try {
      const { ok, d } = await send(q, true);
      if (ok) {
        write(queueKey, []); setQueued(0);
        const rejected = (d.results ?? []).filter((x: { status: string }) => x.status === "REJECTED");
        setMsg(rejected.length ? { ok: false, text: `Se sincronizaron tus marcas; ${rejected.length} fueron rechazadas (${rejected.map((x: { code: string }) => x.code).join(", ")}).` } : { ok: true, text: d.presenceReviewPending?
            "Marca offline provisional sincronizada. Tu responsable revisará la presencia.":"Marcas sin conexión sincronizadas." });
        await load();
      } else if (d.error !== "RATE_LIMITED") { write(queueKey, []); setQueued(0); setMsg({ ok: false, text: explain(d.error) }); }
    } catch { /* sigue sin red: se reintenta al volver */ } finally { flushing.current = false; }
  }, [queueKey, send, load]);

  useEffect(() => { load(); flush(); const on = () => flush(); window.addEventListener("online", on); return () => window.removeEventListener("online", on); }, [load, flush]);
  useEffect(() => { if (status?.state !== "WORKING" && status?.state !== "ON_BREAK" && status?.state !== "ON_MEAL") return; const t = setInterval(() => setSeconds(x => x + 1), 1000); return () => clearInterval(t); }, [status?.state]);
  useEffect(() => { const t = setInterval(load, 60_000); return () => clearInterval(t); }, [load]);

  async function punch(type: string, extra: Record<string, unknown> = {}) {
    if(type==="CLOCK_IN"&&presence?.enabled&&navigator.onLine&&!/^p1_[A-Za-z0-9_-]{16}$/.test(presenceCode.trim())){
      setMsg({ok:false,text:"Escanea el QR de recepción o introduce el código temporal antes de marcar."});
      return;
    }
    setBusy(true); setMsg(null);
    const geo = await position();
    const p: Punch = { clientPunchId: crypto.randomUUID(), type, recordedAtUtc: new Date().toISOString(), timezoneOffsetMinutes: -new Date().getTimezoneOffset(), ianaTimezone: Intl.DateTimeFormat().resolvedOptions().timeZone, geo, monotonicUptimeMs: Math.round(performance.now()), deviceBootId: BOOT,
      presenceCode:type==="CLOCK_IN"&&navigator.onLine?presenceCode.trim()||null:null,...extra };
    try {
      if (!navigator.onLine) throw new Error("offline");
      const { ok, d } = await send([p], false);
      const res = d.results?.[0];
      if (!ok) setMsg({ ok: false, text: explain(d.error) });
      else if (res?.status === "REJECTED") setMsg({ ok: false, text: REJECT[res.code] ?? `Marca rechazada (${res.code}).` });
      else{
        setMsg({ok:true,text:d.presenceReviewPending?
          "Entrada provisional registrada; tu responsable revisará la presencia.":
          res?.flags?.length?"Marca registrada; quedó marcada para revisión.":
          presence?.enabled&&type==="CLOCK_IN"?"Clock In con GPS y QR validados.":"Marca registrada."});
        if(type==="CLOCK_IN")setPresenceCode("");
      }
      await load();
    } catch {
      // Never persist a short-lived QR secret in the device offline queue.
      delete p.presenceCode;
      const q = [...read(queueKey), p]; write(queueKey, q); setQueued(q.length);
      setMsg({ ok: true, text: "Sin conexión: guardamos tu marca en este dispositivo y la enviaremos al reconectar." });
      setStatus(st => st ? { ...st, state: NEXT[type]?.(extra) ?? st.state } : st);
    } finally { setBusy(false); setAttest(false); }
  }

  const st = status?.state ?? "OUT_OF_SHIFT";
  const open = st === "WORKING" || st === "ON_BREAK" || st === "ON_MEAL";
  const meal = status?.rules.breaks.find(b => b.kind === "UNPAID_MEAL"), rest = status?.rules.breaks.find(b => b.kind === "PAID_REST");
  if (compact) return (
    <section className={s.homeClock + " " + s.jornadaPulse} data-jornada-state={st} aria-label="Mi asistencia: control de jornada" aria-busy={busy}>
      <header className={s.homeClockHead}>
        <div className={s.jornadaPulseIntro}><p className={s.homeClockEyebrow}>OPERACIÓN · MI JORNADA</p>
          <h2>Control de jornada</h2>
          <p className={s.muted}>Entrada, pausas y salida en un solo lugar.</p>
        </div>
        <span className={s.state} role="status">{status ? STATE_LABEL[st] ?? st : "Consultando…"}</span>
      </header>
      <div className={s.homeClockMain}>
        <div className={s.jornadaPulseTime}><span className={s.jornadaPulseTimeLabel}>TIEMPO REGISTRADO HOY</span>
          <p className={s.homeClockTimer} aria-live="off">{open ? hms(seconds) : "00:00:00"}</p>
          {open && <p className={s.muted}>{status?.workedMinutesSoFar ?? 0} minutos pagables aproximados</p>}
        </div>
        <div className={s.homeClockActions}>
          {!open && presence?.enabled && <label className={s.muted} style={{display:"grid",gap:5,width:"100%"}}>
            Presence Shield · Código QR de recepción
            <input className={s.input} autoComplete="off" maxLength={19}
             placeholder="p1_..." value={presenceCode} onChange={e=>setPresenceCode(e.target.value.trim())}/>
            <span>GPS + QR · {presence.radiusMeters??50} m. Sin conexión: revisión provisional.</span>
          </label>}
          {!open && <button type="button" className={s.btn} disabled={busy || !status}
            onClick={() => punch("CLOCK_IN")}>Registrar entrada</button>}
          {st === "WORKING" && <>
            {meal && <button type="button" className={s.btnGhost} disabled={busy}
              onClick={() => punch("BREAK_START", { breakKind: "UNPAID_MEAL", breakCode: meal.code })}>Pausa / descanso</button>}
            {rest && <button type="button" className={s.btnGhost} disabled={busy}
              onClick={() => punch("BREAK_START", { breakKind: "PAID_REST", breakCode: rest.code })}>Descanso</button>}
            <button type="button" className={s.btn} disabled={busy} onClick={() => setAttest(true)}>Registrar salida</button>
            {!meal && !rest && <span className={s.muted}>Aún no hay descansos configurados para esta jornada.</span>}
          </>}
          {(st === "ON_BREAK" || st === "ON_MEAL") && <button type="button" className={s.btn}
            disabled={busy} onClick={() => punch("BREAK_END")}>Finalizar pausa · Reanudar</button>}
        </div>
      </div>
      {attest && st === "WORKING" && <fieldset className={s.homeClockAttest} disabled={busy}>
        <legend>Confirmar Clock Out</legend>
        <label><input type="checkbox" checked={ans.tookAllBreaks}
          onChange={e => setAns({ ...ans, tookAllBreaks: e.target.checked })}/> Tomé mis descansos</label>
        <label><input type="checkbox" checked={ans.injuryOrIncident}
          onChange={e => setAns({ ...ans, injuryOrIncident: e.target.checked })}/> Tuve un incidente</label>
        <label><input type="checkbox" checked={ans.workedOffClock}
          onChange={e => setAns({ ...ans, workedOffClock: e.target.checked })}/> Trabajé tiempo sin registrar</label>
        <textarea className={s.input} maxLength={2000} placeholder="Nota opcional"
          value={ans.comment} onChange={e => setAns({ ...ans, comment: e.target.value })}/>
        <div className={s.homeClockActions}>
          <button type="button" className={s.btn} onClick={() => punch("CLOCK_OUT",
            { attestation: { ...ans, comment: ans.comment || undefined } })}>Confirmar salida</button>
          <button type="button" className={s.btnGhost} onClick={() => setAttest(false)}>Cancelar</button>
        </div>
        {(ans.injuryOrIncident || !ans.tookAllBreaks || ans.workedOffClock) && <p className={s.muted}>RR. HH. recibirá una alerta para revisar la jornada.</p>}
      </fieldset>}
      {!!status?.alerts.length && <ul className={s.alerts}>{status.alerts.map(a => <li
        key={a.code} className={`${s.alert} ${s["alert" + a.severity]}`}>{a.message}</li>)}</ul>}
      {queued > 0 && <p className={s.muted}>{queued} marca(s) guardadas sin conexión; se sincronizarán al volver.</p>}
      {msg && <p role="status" className={msg.ok ? s.ok : s.bad}>{msg.text}</p>}
      <footer className={s.homeClockFooter}>
        <Link href={'/asistencia?empresa=' + encodeURIComponent(organizationId)}><span className={s.jornadaPulseLinkIcon}><LineIcon kind="clock" size={20}/></span><span>Mi asistencia</span></Link>
        {showTeam && <Link href={'/asistencia/equipo?empresa=' + encodeURIComponent(organizationId)}><span className={s.jornadaPulseLinkIcon}><LineIcon kind="team" size={20}/></span><span>Mi equipo</span></Link>}
      </footer>
    </section>
  );
  return (
    <section className={`${s.panel} ${s.clock}`} aria-labelledby="checada" aria-busy={busy}>
      <h2 id="checada" style={{ margin: 0 }}>Checada</h2>
      <p><span className={s.state}>{STATE_LABEL[st] ?? st}</span></p>
      <p className={s.timer} aria-live="off" data-idle={open?undefined:"true"}>{open ? hms(seconds) : "00:00:00"}</p>
      {status?.shift && <p className={s.muted}>Turno: {new Date(status.shift.startUtc).toLocaleTimeString("es-MX", { timeStyle: "short" })} – {new Date(status.shift.endUtc).toLocaleTimeString("es-MX", { timeStyle: "short" })}</p>}
      {open && <p className={s.muted}>Llevas {Math.floor((status?.workedMinutesSoFar ?? 0) / 60)} h {(status?.workedMinutesSoFar ?? 0) % 60} min pagables hoy.</p>}
      {!!status?.alerts.length && <ul className={s.alerts}>{status.alerts.map(a => <li key={a.code} className={`${s.alert} ${s["alert" + a.severity]}`}>{a.message}</li>)}</ul>}
      {!open && presence?.enabled&&<label className={s.muted} style={{display:"grid",gap:5}}>
        Presence Shield · Escanea el QR en recepción o introduce el código temporal
        <input className={s.input} autoComplete="off" maxLength={19}
         placeholder="p1_..." value={presenceCode} onChange={e=>setPresenceCode(e.target.value.trim())}/>
        <span>GPS y QR dentro de {presence.radiusMeters??50} m. Sin conexión, la entrada se revisará.</span>
      </label>}
      {!open && <button className={s.btnBig} disabled={busy} onClick={() => punch("CLOCK_IN")}>Registrar entrada</button>}
      {st === "WORKING" && !attest && (
        <div className={s.row} style={{ justifyContent: "center" }}>
          {meal && <button className={s.btn} disabled={busy} onClick={() => punch("BREAK_START", { breakKind: "UNPAID_MEAL", breakCode: meal.code })}>Iniciar comida</button>}
          {rest && <button className={s.btnGhost} disabled={busy} onClick={() => punch("BREAK_START", { breakKind: "PAID_REST", breakCode: rest.code })}>Descanso pagado</button>}
          <button className={s.btnGhost} disabled={busy} onClick={() => setAttest(true)}>Registrar salida</button>
        </div>)}
      {(st === "ON_BREAK" || st === "ON_MEAL") && <button className={s.btnBig} disabled={busy} onClick={() => punch("BREAK_END")}>Regresar a trabajar</button>}
      {attest && (
        <fieldset className={s.form} style={{ textAlign: "left", border: "1px solid var(--line)", borderRadius: 14, padding: 14 }}>
          <legend className={s.name}>Antes de salir</legend>
          <label><input type="checkbox" checked={ans.tookAllBreaks} onChange={e => setAns({ ...ans, tookAllBreaks: e.target.checked })} /> Pude tomar todos mis descansos</label>
          <label><input type="checkbox" checked={ans.injuryOrIncident} onChange={e => setAns({ ...ans, injuryOrIncident: e.target.checked })} /> Tuve un accidente o incidente</label>
          <label><input type="checkbox" checked={ans.workedOffClock} onChange={e => setAns({ ...ans, workedOffClock: e.target.checked })} /> Trabajé tiempo sin registrar</label>
          <textarea className={s.input} maxLength={2000} placeholder="Comentario (opcional)" value={ans.comment} onChange={e => setAns({ ...ans, comment: e.target.value })} />
          <div className={s.row}><button className={s.btn} disabled={busy} onClick={() => punch("CLOCK_OUT", { attestation: { ...ans, comment: ans.comment || undefined } })}>Confirmar salida</button><button className={s.btnGhost} onClick={() => setAttest(false)}>Cancelar</button></div>
          {(ans.injuryOrIncident || !ans.tookAllBreaks || ans.workedOffClock) && <p className={s.muted}>RR. HH. recibirá un aviso prioritario para revisar tu jornada.</p>}
        </fieldset>)}
      {queued > 0 && <p className={s.muted}>{queued} marca(s) pendientes de sincronizar.</p>}
      {msg && <p role="status" className={msg.ok ? s.ok : s.bad}>{msg.text}</p>}
    </section>
  );
}

const NEXT: Record<string, (x: Record<string, unknown>) => string> = { CLOCK_IN: () => "WORKING", BREAK_START: x => (x.breakKind === "UNPAID_MEAL" ? "ON_MEAL" : "ON_BREAK"), BREAK_END: () => "WORKING", CLOCK_OUT: () => "COMPLETED" };
const REJECT: Record<string, string> = {
  CLOCK_IN_TOO_EARLY: "Aún es muy temprano para registrar tu entrada.", REST_PERIOD_NOT_MET: "No ha pasado el descanso mínimo desde tu última salida.",
  BREAK_LOCKOUT_ACTIVE: "Todavía no se cumple el tiempo mínimo de tu descanso.", OUTSIDE_GEOFENCE: "Estás fuera de la zona autorizada.", GPS_REQUIRED: "Activa tu ubicación para registrar.",
  GPS_ACCURACY_TOO_LOW: "La precisión del GPS es muy baja; intenta al aire libre.", MOCK_LOCATION_BLOCKED: "Se detectó una ubicación simulada.", BIOMETRIC_MISMATCH: "La verificación biométrica no coincide.",
  PRESENCE_QR_REQUIRED:"Escanea el QR temporal de recepción.",PRESENCE_QR_EXPIRED:"El QR caducó; escanea el nuevo código.",
  PRESENCE_QR_ALREADY_USED:"Ya utilizaste ese QR. Escanea el nuevo código.",PRESENCE_GPS_REQUIRED:"Activa la ubicación precisa para marcar en oficina.",
  PRESENCE_GPS_INACCURATE:"La señal GPS es poco precisa; intenta otra vez desde la oficina.",
  PRESENCE_OUTSIDE_OFFICE:"No se pudo comprobar que estés dentro de la zona autorizada.",
  PRESENCE_OFFICE_NOT_CONFIGURED:"Esta sucursal necesita una geocerca activa.",
  PRESENCE_PROOF_REQUIRED:"Es necesario validar QR y GPS para esta entrada.",
  INVALID_TRANSITION: "Esa acción no corresponde a tu estado actual.", DEVICE_CLOCK_AHEAD: "La hora de tu dispositivo está adelantada.", WIFI_NOT_AUTHORIZED: "Conéctate a la red Wi-Fi autorizada.", IP_NOT_AUTHORIZED: "Tu red no está autorizada para registrar.",
};
