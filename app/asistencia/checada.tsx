"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import LineIcon from "../components/line-icon";
import { explain } from "./api";
import s from "./asistencia.module.css";
import { JornadaTimeline, JornadaBento, JornadaTile, JornadaEvents, JornadaWeek } from "./jornada-command";

type Alert = { code: string; severity: "INFO" | "WARNING" | "CRITICAL"; message: string };
type Status = { timezone?: string; recentActivity?: {type:string;at:string}[] | null; week?: {workedMinutes:number;overtimeMinutes:number;targetMinutes?:number}; state: string; timerSeconds: number; workedMinutesSoFar: number; alerts: Alert[]; shift: { startUtc: string; endUtc: string } | null; rules: { breaks: { code: string; kind: string }[] } };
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
  return new Promise(res => navigator.geolocation.getCurrentPosition(p => res({ lat: p.coords.latitude, lng: p.coords.longitude, accuracyMeters: Math.round(p.coords.accuracy) }), () => res(null), { enableHighAccuracy: true, timeout: 8000, maximumAge: 30000 }));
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
  const [presenceEnabled,setPresenceEnabled]=useState(false);
  const [presenceQr,setPresenceQr]=useState(false);
  const [attest, setAttest] = useState(false);
  const [ans, setAns] = useState({ tookAllBreaks: true, injuryOrIncident: false, workedOffClock: false, comment: "" });
  const flushing = useRef(false);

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
        const provisional=(d.results??[]).filter((x:{presence?:string})=>x.presence==="PROVISIONAL");
        setMsg(rejected.length
          ?{ok:false,text:`Se sincronizaron tus marcas; ${rejected.length} fueron rechazadas.`}
          :{ok:true,text:provisional.length
            ?`${provisional.length} entrada(s) provisional(es) sincronizadas. Están pendientes de revisión de RH.`
            :"Marcas sin conexión sincronizadas."});
        await load();
      } else if (d.error !== "RATE_LIMITED") { write(queueKey, []); setQueued(0); setMsg({ ok: false, text: explain(d.error) }); }
    } catch { /* sigue sin red: se reintenta al volver */ } finally { flushing.current = false; }
  }, [queueKey, send, load]);

  useEffect(()=>{
    const token=new URLSearchParams(window.location.search).get("presenceToken");
    setPresenceQr(!!token);
    let active=true;
    fetch("/api/v1/presence/settings?organizationId="+encodeURIComponent(organizationId),
     {credentials:"same-origin",cache:"no-store"})
     .then(r=>r.ok?r.json():null)
     .then(j=>{if(active)setPresenceEnabled(j?.enabled===true);})
     .catch(()=>{});
    return()=>{active=false;};
  },[organizationId]);
  useEffect(() => { load(); flush(); const on = () => flush(); window.addEventListener("online", on); return () => window.removeEventListener("online", on); }, [load, flush]);
  useEffect(() => { if (status?.state !== "WORKING" && status?.state !== "ON_BREAK" && status?.state !== "ON_MEAL") return; const t = setInterval(() => setSeconds(x => x + 1), 1000); return () => clearInterval(t); }, [status?.state]);
  useEffect(() => { const t = setInterval(load, 60_000); return () => clearInterval(t); }, [load]);

  async function punch(type: string, extra: Record<string, unknown> = {}) {
    setBusy(true); setMsg(null);
    const geo = await position();
    const presenceToken=type==="CLOCK_IN"&&typeof window!=="undefined"
      ?new URLSearchParams(window.location.search).get("presenceToken"):null;
    const p: Punch = { presenceToken, clientPunchId: crypto.randomUUID(), type, recordedAtUtc: new Date().toISOString(), timezoneOffsetMinutes: -new Date().getTimezoneOffset(), ianaTimezone: Intl.DateTimeFormat().resolvedOptions().timeZone, geo, monotonicUptimeMs: Math.round(performance.now()), deviceBootId: BOOT, ...extra };
    try {
      if (!navigator.onLine) throw new Error("offline");
      const { ok, d } = await send([p], false);
      const res = d.results?.[0];
      if (!ok) setMsg({ ok: false, text: REJECT[d.error]??explain(d.error) });
      else if (res?.status === "REJECTED") setMsg({ ok: false, text: REJECT[res.code] ?? `Marca rechazada (${res.code}).` });
      else setMsg({ok:true,text:res?.presence==="PROVISIONAL"
        ?"Entrada provisional registrada; RR. HH. debe revisar la presencia."
        :res?.presence==="VERIFIED"?"Presencia validada con GPS + QR. Entrada registrada."
        :res?.flags?.length?"Marca registrada; quedó marcada para revisión.":"Marca registrada."});
      await load();
    } catch {
      const q = [...read(queueKey), p]; write(queueKey, q); setQueued(q.length);
      setMsg({ ok: true, text: "Sin conexión: guardamos tu marca en este dispositivo y la enviaremos al reconectar." });
      setStatus(st => st ? { ...st, state: NEXT[type]?.(extra) ?? st.state } : st);
    } finally { setBusy(false); setAttest(false); }
  }

  const st = status?.state ?? "OUT_OF_SHIFT";
  const open = st === "WORKING" || st === "ON_BREAK" || st === "ON_MEAL";
  const meal = status?.rules.breaks.find(b => b.kind === "UNPAID_MEAL"), rest = status?.rules.breaks.find(b => b.kind === "PAID_REST");
  const activityLabels: Record<string,string> = {CLOCK_IN:"Entrada registrada",BREAK_START:"Inicio de pausa",BREAK_END:"Jornada reanudada",CLOCK_OUT:"Salida registrada"};
  const activity = (status?.recentActivity ?? []).map(a=>({at:a.at,label:activityLabels[a.type] ?? a.type}));
  if (compact) return (
    <section className={s.homeClock + " " + s.jornadaPulse} data-jornada-state={st} aria-label="Mi asistencia: control de jornada" aria-busy={busy}>
      <div className={s.jornadaPulseHero}>
      <header className={s.homeClockHead}>
        <div className={s.jornadaPulseIntro}><p className={s.homeClockEyebrow}>OPERACIÓN · MI JORNADA</p>
          <h2>Mi jornada</h2>
          <p className={s.muted}>Entrada, pausas y salida en un solo lugar.</p>
        </div>
        <span className={s.state} role="status">{status ? STATE_LABEL[st] ?? st : "Consultando…"}</span>
      </header>
      <div className={s.homeClockMain}>
        <div className={s.jornadaPulseTime}><span className={s.jornadaPulseTimeLabel}>TIEMPO DEL SEGMENTO ACTIVO</span>
          <p className={s.homeClockTimer} aria-live="off">{open ? hms(seconds) : "00:00:00"}</p>
          {open && <p className={s.muted}>{status?.workedMinutesSoFar ?? 0} minutos pagables aproximados</p>}
        </div>
        <JornadaTimeline shift={status?.shift} timezone={status?.timezone}/>
        <div className={s.homeClockActions}>
          {!open && presenceEnabled && <p className={s.muted}>
            Presence Shield · {presenceQr?"QR leído. Registra tu entrada antes de que venza.":"Escanea el QR de la oficina y activa la ubicación."}
          </p>}
          {!open && <button type="button" className={s.btn} disabled={busy || !status}
            onClick={() => punch("CLOCK_IN")}><LineIcon kind="checkin" size={20}/>Registrar entrada</button>}
          {st === "WORKING" && <>
            {meal && <button type="button" className={s.btnGhost} disabled={busy}
              onClick={() => punch("BREAK_START", { breakKind: "UNPAID_MEAL", breakCode: meal.code })}><LineIcon kind="break" size={20}/>Pausa / descanso</button>}
            {rest && <button type="button" className={s.btnGhost} disabled={busy}
              onClick={() => punch("BREAK_START", { breakKind: "PAID_REST", breakCode: rest.code })}><LineIcon kind="break" size={20}/>Descanso</button>}
            <button type="button" className={s.btn} disabled={busy} onClick={() => setAttest(true)}><LineIcon kind="checkout" size={20}/>Registrar salida</button>
            {!meal && !rest && <span className={s.muted}>Aún no hay descansos configurados para esta jornada.</span>}
          </>}
          {(st === "ON_BREAK" || st === "ON_MEAL") && <button type="button" className={s.btn}
            disabled={busy} onClick={() => punch("BREAK_END")}><LineIcon kind="resume" size={20}/>Finalizar pausa · Reanudar</button>}
        </div>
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
      <JornadaBento>
        <JornadaTile title="Mi tiempo" icon="clock">
          <p className={s.commandValue}>{status ? hms(Math.max(0, Math.floor(status.workedMinutesSoFar * 60))) : "—"}</p>
          <p className={s.commandMuted}>Tiempo pagable aproximado según el último cálculo del servidor.</p>
          <Link href={'/asistencia/historial?empresa=' + encodeURIComponent(organizationId)}>Consultar mi historial</Link>
        </JornadaTile>
        <JornadaTile title="Mi semana" icon="attendance-overview">
          {status?.week ? <JornadaWeek {...status.week}/> : <p className={s.commandMuted}>Resumen semanal no disponible todavía.</p>}
        </JornadaTile>
        <JornadaTile title="Actividad de hoy" icon="history">
          <p className={s.commandValue}>{status ? STATE_LABEL[st] ?? st : "Consultando…"}</p>
          <p className={s.commandMuted}>Último estado conocido{queued > 0 ? " · marcas pendientes de sincronización" : ""}.</p>
          {activity.length > 0 ? <JornadaEvents events={activity.slice(-6)} timezone={status?.timezone}/> : <p className={s.commandMuted}>Sin marcas de sesión activa para mostrar.</p>}
          <Link href={'/asistencia?empresa=' + encodeURIComponent(organizationId)}>Ver registros de asistencia</Link>
        </JornadaTile>
        <JornadaTile title="Alertas de jornada" icon="bell">
          {status ? status.alerts.length ? <ul className={s.alerts}>{status.alerts.map(a => <li key={a.code} className={`${s.alert} ${s["alert" + a.severity]}`}>{a.message}</li>)}</ul> : <p className={s.commandMuted}>Sin alertas en el último estado recibido.</p> : <p className={s.commandMuted}>Consultando avisos…</p>}
        </JornadaTile>
        {presenceEnabled && <JornadaTile title="Presence Shield" icon="administration">
          <p className={s.commandValue}>Protección habilitada</p>
          <p className={s.commandMuted}>{presenceQr ? "QR leído; la validación se realiza al registrar la entrada." : "La entrada requiere las comprobaciones configuradas por tu empresa."}</p>
        </JornadaTile>}
        <JornadaTile title="Solicitudes" icon="approval">
          <p className={s.commandMuted}>Consulta el flujo de autorización y solicita tiempo extra antes de trabajarlo.</p>
          <Link href={'/asistencia?empresa=' + encodeURIComponent(organizationId) + '#solicitudes-horas-extra'}>Gestionar horas extra</Link>
        </JornadaTile>
        <JornadaTile title="Nara · orientación" icon="help">
          <p className={s.commandMuted}>{status?.alerts.length ? "Revisa los avisos de tu jornada y consulta a tu responsable si necesitas aclararlos." : queued > 0 ? "Al recuperar la conexión, tus marcas pendientes se sincronizarán." : "Consulta las reglas de descanso y horario asignadas por tu empresa."}</p>
          <Link href="/guias/registrar-asistencia">Guía de asistencia</Link>
        </JornadaTile>
      </JornadaBento>
      {queued > 0 && <p className={s.muted}>{queued} marca(s) guardadas sin conexión; se sincronizarán al volver.</p>}
      {msg && <p role="status" className={msg.ok ? s.ok : s.bad}>{msg.text}</p>}
      <footer className={s.homeClockFooter}>
        <Link href={'/asistencia?empresa=' + encodeURIComponent(organizationId)}><span className={s.jornadaPulseLinkIcon}><LineIcon kind="attendance-overview" size={20}/></span><span>Mi asistencia</span><LineIcon kind="navigate" size={16}/></Link>
        {showTeam && <Link href={'/asistencia/equipo?empresa=' + encodeURIComponent(organizationId)}><span className={s.jornadaPulseLinkIcon}><LineIcon kind="team-connection" size={20}/></span><span>Mi equipo</span><LineIcon kind="navigate" size={16}/></Link>}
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
      {!open && presenceEnabled&&<p className={s.muted}>
        Presence Shield · {presenceQr?"QR de oficina leído; confirma dentro de su vigencia.":"Escanea primero el QR de la oficina y activa la ubicación."}
      </p>}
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
  PRESENCE_QR_REQUIRED:"Escanea el código QR vigente de tu oficina antes de registrar entrada.",
  PRESENCE_QR_EXPIRED:"El QR venció. Escanea el código actual de tu oficina.",
  PRESENCE_QR_REPLAYED:"Este QR ya se utilizó para otra entrada tuya. Escanea uno nuevo.",
  PRESENCE_GPS_REQUIRED:"Activa la ubicación de tu teléfono para comprobar que estás en la oficina.",
  PRESENCE_GPS_INACCURATE:"No fue posible confirmar tu posición. Busca mejor señal de GPS.",
  PRESENCE_OUTSIDE_RADIUS:"Tu ubicación está fuera del radio permitido de esta oficina.",
  PRESENCE_OFFICE_LOCATION_MISSING:"La sucursal todavía no tiene un punto GPS autorizado.",
  OFFLINE_EVIDENCE_TOO_RECENT:"No se pudo demostrar que la marca ocurrió sin conexión.",
  CLOCK_IN_TOO_EARLY: "Aún es muy temprano para registrar tu entrada.", REST_PERIOD_NOT_MET: "No ha pasado el descanso mínimo desde tu última salida.",
  BREAK_LOCKOUT_ACTIVE: "Todavía no se cumple el tiempo mínimo de tu descanso.", OUTSIDE_GEOFENCE: "Estás fuera de la zona autorizada.", GPS_REQUIRED: "Activa tu ubicación para registrar.",
  GPS_ACCURACY_TOO_LOW: "La precisión del GPS es muy baja; intenta al aire libre.", MOCK_LOCATION_BLOCKED: "Se detectó una ubicación simulada.", BIOMETRIC_MISMATCH: "La verificación biométrica no coincide.",
  INVALID_TRANSITION: "Esa acción no corresponde a tu estado actual.", DEVICE_CLOCK_AHEAD: "La hora de tu dispositivo está adelantada.", WIFI_NOT_AUTHORIZED: "Conéctate a la red Wi-Fi autorizada.", IP_NOT_AUTHORIZED: "Tu red no está autorizada para registrar.",
};
