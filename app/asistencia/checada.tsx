"use client";
import { offlineBreakLock } from "../../lib/time-tracking/break-lock";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import LineIcon from "../components/line-icon";
import { MAX_PUNCH_BATCH, reconcilePunchQueue } from "../../lib/time-tracking/web-punch-queue";
import { isAccessLossError } from "../../lib/time-tracking/offline-recovery.mjs";
import { busyRetryDelayMs } from "../../lib/time-tracking/punch-batch-recovery.mjs";
import { explain } from "./api";
import s from "./asistencia.module.css";
import { Button, Checkbox, TextArea } from "../ui";
import { PresenceCamera } from "./presence-camera";
import HorizonteClock from "../horizonte/clock";
import { useHorizonte } from "../horizonte/stage";
import { horizonteCopy } from "../../lib/horizonte/scene";
import { useLanguage } from "../components/localization/provider";
import { clockAlertText, clockPanelText, clockTimeLocale } from "../../lib/horizonte/clock-panel";
import { JornadaTimeline, JornadaBento, JornadaTile, JornadaEvents, JornadaWeek } from "./jornada-command";

type Alert = { code: string; severity: "INFO" | "WARNING" | "CRITICAL"; message: string; dueAtUtc?: string | null };
type Status = { timezone?: string; recentActivity?: {type:string;at:string}[] | null; week?: {workedMinutes:number;overtimeMinutes:number;targetMinutes?:number}; state: string; timerSeconds: number; workedMinutesSoFar: number; alerts: Alert[]; shift: { startUtc: string; endUtc: string } | null; rules: { breaks: { code: string; kind: string; minMinutes?: number; lockoutEarlyReturn?: boolean }[] } };
type Punch = Record<string, unknown> & { clientPunchId: string; type: string };

const STATE_LABEL: Record<string, string> = { OUT_OF_SHIFT: "Fuera de turno", WORKING: "Trabajando", ON_BREAK: "En descanso", ON_MEAL: "En comida", COMPLETED: "Jornada terminada", AUTO_CLOSED_ANOMALY: "Cerrada automáticamente" };
const pad = (n: number) => String(n).padStart(2, "0");
const hms = (sec: number) => `${pad(Math.floor(sec / 3600))}:${pad(Math.floor((sec % 3600) / 60))}:${pad(sec % 60)}`;
// Identificador del arranque de esta pestaña + reloj monotónico (performance.now) para detectar relojes alterados.
const BOOT = typeof crypto !== "undefined" && "randomUUID" in crypto ? `web-${crypto.randomUUID()}` : `web-${Date.now()}`;
const read = (k: string): Punch[] => { try { const v = JSON.parse(localStorage.getItem(k) ?? "[]"); return Array.isArray(v) ? v : []; } catch { return []; } };
const write = (k: string, v: Punch[]) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } };

async function position(): Promise<{ lat: number; lng: number; accuracyMeters: number } | null> {
  if (typeof navigator === "undefined" || !navigator.geolocation) return null;
  return new Promise(res => navigator.geolocation.getCurrentPosition(p => res({ lat: p.coords.latitude, lng: p.coords.longitude, accuracyMeters: Math.round(p.coords.accuracy) }), () => res(null), { enableHighAccuracy: true, timeout: 8000, maximumAge: 30000 }));
}

/** El `timeout` del GPS no corre mientras el permiso está sin responder: sin este límite, el botón quedaría bloqueado. */
const within = <T,>(value: Promise<T>, ms: number): Promise<T | null> =>
  Promise.race([value, new Promise<null>(res => setTimeout(() => res(null), ms))]);

async function readPresenceSettings(organizationId: string): Promise<{ enabled: boolean; sites: string[] } | null> {
  try {
    const response = await fetch("/api/v1/presence/settings?organizationId=" + encodeURIComponent(organizationId), { credentials: "same-origin", cache: "no-store" });
    const body = response.ok ? await response.json() : null;
    if (typeof body?.enabled !== "boolean") return null;
    return { enabled: body.enabled, sites: Array.isArray(body.sites) ? body.sites.filter((x: unknown) => typeof x === "string").slice(0, 50) : [] };
  } catch { return null; }
}

export function Checada({ organizationId, employeeId, compact = false, showTeam = false }: {
  organizationId: string; employeeId: string; compact?: boolean; showTeam?: boolean
}) {
  const legacyQueueKey = `tt-queue:${organizationId}`;
  const queueKey = `${legacyQueueKey}:${employeeId}`;
  const [status, setStatus] = useState<Status | null>(null);
  const [seconds, setSeconds] = useState(0);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [queued, setQueued] = useState(0);
  const [hasUnassignedQueue, setHasUnassignedQueue] = useState(false);
  const [accessLost, setAccessLost] = useState(false);
  const [presenceEnabled,setPresenceEnabled]=useState(false);
  const [presenceReady,setPresenceReady]=useState(false);
  const [scan,setScan]=useState<{type:"CLOCK_IN"|"CLOCK_OUT";extra:Record<string,unknown>;geo:ReturnType<typeof position>}|null>(null);
  const [presenceSites,setPresenceSites]=useState<string[]>([]);
  const [attest, setAttest] = useState(false);
  const [ans, setAns] = useState({ tookAllBreaks: true, injuryOrIncident: false, workedOffClock: false, comment: "" });
  const flushing = useRef(false);
  const horizonte = useHorizonte();
  const { locale } = useLanguage();
  const t = clockPanelText(locale);

  const load = useCallback(async () => {
    try {
      const r = await fetch(`/api/v1/employees/me/shift-status?organizationId=${organizationId}`, { credentials: "same-origin", cache: "no-store" });
      if (!r.ok) return setMsg({ ok: false, text: t(explain((await r.json().catch(() => ({}))).error)) });
      const d = await r.json() as Status; setStatus(d); setSeconds(d.timerSeconds);
    } catch { setMsg({ ok: false, text: t("Sin conexión: mostramos tu último estado conocido.") }); }
  }, [organizationId, t]);

  const send = useCallback(async (punches: Punch[], offline: boolean) => {
    const r = await fetch("/api/v1/punches", { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ organizationId, expectedEmployeeId: employeeId, isOfflineSync: offline, deviceBootId: BOOT, deviceUptimeAtSendMs: Math.round(performance.now()), punches }) });
    const d = await r.json().catch(() => ({}));
    return { ok: r.ok, status: r.status, d };
  }, [employeeId, organizationId]);

  const busyAttempts = useRef(0);
  const flushOnce = useCallback(async () => {
    const queue = read(queueKey);
    setQueued(queue.length);
    if (!queue.length || !navigator.onLine) return;
    flushing.current = true;
    try {
      const batch = queue.slice(0, MAX_PUNCH_BATCH);
      const { ok, d } = await send(batch, true);
      if (!ok && d.error === "PUNCH_BATCH_BUSY") {
        // Otro envío de esta persona está en curso: la cola se conserva y se reintenta sola.
        const delay = busyRetryDelayMs(busyAttempts.current++);
        setTimeout(() => { void flushRef.current(); }, delay);
        return;
      }
      busyAttempts.current = 0;
      if (!ok) {
        if (isAccessLossError(d.error)) setAccessLost(true);
        setMsg({ ok: false, text: isAccessLossError(d.error)
          ? t("Tu acceso a la empresa cambió. Las marcas siguen guardadas en este dispositivo; envíalas a Recursos Humanos desde «Recuperar marcas sin conexión» antes de borrar datos del navegador.")
          : t("{x} Las marcas siguen pendientes en este dispositivo.", { x: t(explain(d.error)) }) });
        return;
      }
      const { remaining, missing, rejected, provisional } = reconcilePunchQueue(read(queueKey), batch, d.results);
      if (!write(queueKey, remaining)) {
        setMsg({ ok: false, text: t("No se pudo actualizar la cola de este dispositivo. Las marcas podrán reenviarse.") });
        return;
      }
      setQueued(remaining.length);
      if (missing) {
        setMsg({ ok: false, text: t("Algunas marcas siguen pendientes porque no se recibió confirmación.") });
      } else if (rejected) {
        setMsg({ ok: false, text: t("Se sincronizó el lote; {x} marca(s) fueron rechazadas.", { x: rejected }) });
      } else if (provisional) {
        setMsg({ ok: true, text: t("{x} entrada(s) provisional(es) sincronizadas. Están pendientes de revisión de RH.", { x: provisional }) });
      } else {
        setMsg({ ok: true, text: remaining.length ? t("Lote sincronizado. Quedan marcas pendientes.") : t("Marcas sin conexión sincronizadas.") });
      }
      await load();
    } catch {
      // Reenviar conservando los mismos identificadores si no hay confirmación.
    } finally {
      flushing.current = false;
    }
  }, [queueKey, send, load, t]);
  // Bloque 9: una sola pestaña envía la cola a la vez (Web Locks); las demás no la duplican.
  const flush = useCallback(async () => {
    if (flushing.current) return;
    const locks = (navigator as Navigator & { locks?: { request: (name: string, opts: { ifAvailable: boolean }, cb: (lock: unknown) => Promise<void>) => Promise<void> } }).locks;
    if (!locks) return flushOnce();
    await locks.request("tt-flush:" + queueKey, { ifAvailable: true }, async lock => { if (lock) await flushOnce(); });
  }, [flushOnce, queueKey]);
  const flushRef = useRef(flush);
  useEffect(() => { flushRef.current = flush; }, [flush]);
  useEffect(() => { const v = () => { if (document.visibilityState === "visible" && read(queueKey).length) void flush(); }; document.addEventListener("visibilitychange", v); return () => document.removeEventListener("visibilitychange", v); }, [flush, queueKey]);

  useEffect(()=>{
    setPresenceReady(false);
    setPresenceEnabled(false);
    let active=true;
    void readPresenceSettings(organizationId).then(found=>{
      if(!active||!found)return;
      setPresenceReady(true);setPresenceEnabled(found.enabled);setPresenceSites(found.sites);
    });
    return()=>{active=false;};
  },[organizationId]);
  useEffect(() => { setHasUnassignedQueue(read(legacyQueueKey).length > 0); }, [legacyQueueKey]);
  useEffect(() => { load(); flush(); const on = () => flush(); window.addEventListener("online", on); return () => window.removeEventListener("online", on); }, [load, flush]);
  useEffect(() => { if (status?.state !== "WORKING" && status?.state !== "ON_BREAK" && status?.state !== "ON_MEAL") return; const t = setInterval(() => setSeconds(x => x + 1), 1000); return () => clearInterval(t); }, [status?.state]);
  useEffect(() => { const t = setInterval(() => { if (read(queueKey).length) void flush(); else void load(); }, 60_000); return () => clearInterval(t); }, [flush, load, queueKey]);

  /** `scanned` llega cuando la cámara ya terminó: con token, o con null si la salida se registra sin QR. */
  async function punch(type: string, extra: Record<string, unknown> = {}, scanned?: { token: string | null; geo: ReturnType<typeof position> }) {
    setBusy(true); setMsg(null);
    // Sin conexión no se escanea: el QR vencería antes de enviarse. La marca se guarda y queda en revisión.
    if ((type === "CLOCK_IN" || type === "CLOCK_OUT") && !scanned && navigator.onLine) {
      let required = presenceEnabled;
      if (!presenceReady) {
        const found = await readPresenceSettings(organizationId);
        if (!found) { setBusy(false); setMsg({ ok: false, text: t("No se pudo confirmar si tu empresa pide QR. Revisa tu conexión y vuelve a intentarlo.") }); return; }
        required = found.enabled;
        setPresenceReady(true); setPresenceEnabled(found.enabled); setPresenceSites(found.sites);
      }
      // La ubicación se pide mientras la persona escanea, para no hacerla esperar dos veces.
      if (required) { setScan({ type, extra, geo: position() }); return; }
    }
    const recordedAtUtc = new Date().toISOString();
    const monotonicUptimeMs = Math.round(performance.now());
    const timezoneOffsetMinutes = -new Date(recordedAtUtc).getTimezoneOffset();
    const ianaTimezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    const geo = await within(scanned?.geo ?? position(), scanned ? 20_000 : 9_000);
    const presenceToken = scanned?.token ?? null;
    const p: Punch = { presenceToken, clientPunchId: crypto.randomUUID(), type, recordedAtUtc, timezoneOffsetMinutes, ianaTimezone, geo, monotonicUptimeMs, deviceBootId: BOOT, ...extra };
    try {
      if (!navigator.onLine || read(queueKey).length) throw new Error("queue");
      const { ok, status: responseStatus, d } = await send([p], false);
      const res = Array.isArray(d.results) ? d.results.find((item: { clientPunchId?: string } | null) =>
        item?.clientPunchId === p.clientPunchId) : null;
      if (d.error === "PUNCH_BATCH_BUSY") { setTimeout(() => { void flushRef.current(); }, busyRetryDelayMs(0)); throw new Error("busy"); }
      if (responseStatus >= 500 || responseStatus === 429 ||
        (ok && !["ACCEPTED", "DUPLICATE", "REJECTED"].includes(res?.status))) {
        throw new Error("unconfirmed");
      }
      if (!ok) setMsg({ ok: false, text: t(REJECT[d.error]??explain(d.error)) });
      else if (res?.status === "REJECTED") setMsg({ ok: false, text: REJECT[res.code] ? t(REJECT[res.code]) : t("Marca rechazada ({x}).", { x: res.code }) });
      else setMsg({ok:true,text:res?.presence==="PROVISIONAL"
        ?type === "CLOCK_OUT" ? t("Salida registrada. RR. HH. debe revisar la presencia.") : t("Entrada registrada. RR. HH. debe revisar la presencia.")
        :res?.presence==="VERIFIED"?t("Presencia validada con GPS + QR. Marca registrada.")
        :res?.flags?.length?t("Marca registrada; quedó marcada para revisión."):t("Marca registrada.")});
      await load();
    } catch {
      const queue = [...read(queueKey), p];
      if (write(queueKey, queue)) {
        setQueued(queue.length);
        setMsg({ ok: true, text: t("Tu marca quedó guardada en este dispositivo, pendiente de sincronizar.") });
        setStatus(st => st ? { ...st, state: NEXT[type]?.(extra) ?? st.state,
          alerts: [...st.alerts.filter(a => a.code !== "BREAK_LOCKOUT"), ...(type === "BREAK_START" ? offlineBreakLock(st.rules.breaks, { recordedAtUtc, ...extra }) : [])] } : st);
        if (type === "BREAK_START") setSeconds(0);
      } else {
        setMsg({ ok: false, text: t("No se pudo guardar tu marca en este dispositivo. Vuelve a intentar con conexión.") });
      }
    } finally { setBusy(false); setAttest(false); }
  }

  const finishScan = (token: string | null) => { if (!scan) return; setScan(null); void punch(scan.type, scan.extra, { token, geo: scan.geo }); };
  const scanner = scan && <PresenceCamera action={scan.type} onRead={finishScan} onCancel={() => { setScan(null); setBusy(false); }}
    onSkip={scan.type === "CLOCK_OUT" ? () => finishScan(null) : undefined} />;
  const st = status?.state ?? "OUT_OF_SHIFT";
  const open = st === "WORKING" || st === "ON_BREAK" || st === "ON_MEAL";
  const meal = status?.rules.breaks.find(b => b.kind === "UNPAID_MEAL"), rest = status?.rules.breaks.find(b => b.kind === "PAID_REST");
  // El servidor rechaza el regreso antes del mínimo: se explica junto al botón en lugar de dejar que falle.
  const resumeAt = st === "ON_BREAK" || st === "ON_MEAL" ? status?.alerts.find(a => a.code === "BREAK_LOCKOUT")?.dueAtUtc : null;
  const resumeWaitMs = resumeAt ? Date.parse(resumeAt) - Date.now() : 0;
  const resumeLocked = resumeWaitMs > 0;
  const resumeNote = resumeAt && resumeLocked && <p className={`${s.muted} ${s.clockNote}`}>
    {t("Podrás reanudar a las {x} (faltan {y} min). Tu empresa pide un descanso mínimo.", { x: new Date(resumeAt).toLocaleTimeString(clockTimeLocale(locale), { hour: "numeric", minute: "2-digit", hour12: true, timeZone: status?.timezone }), y: Math.ceil(resumeWaitMs / 60_000) })}
  </p>;
  const mealNote = st === "WORKING" && meal?.lockoutEarlyReturn && !!meal.minMinutes && <p className={`${s.muted} ${s.clockNote}`}>
    {t("Tu comida dura al menos {x} min: no podrás reanudar antes.", { x: meal.minMinutes })}
  </p>;
  const activityLabels: Record<string,string> = {CLOCK_IN:t("Entrada registrada"),BREAK_START:t("Inicio de pausa"),BREAK_END:t("Jornada reanudada"),CLOCK_OUT:t("Salida registrada")};
  const activity = (status?.recentActivity ?? []).map(a=>({at:a.at,label:activityLabels[a.type] ?? a.type}));
  const unassignedQueueNotice = <>
    {hasUnassignedQueue && <p className={s.muted} role="status">
      {t("Este dispositivo conserva marcas anteriores sin cuenta identificada. Solicita a Recursos Humanos que revise las marcas faltantes.")}
    </p>}
    {accessLost && queued > 0 && <p><Link className={s.btnGhost} href="/offline/recuperar-marcas">{t("Recuperar marcas sin conexión")}</Link></p>}
  </>;
  const attestForm = attest && st === "WORKING" && <fieldset className={s.homeClockAttest} disabled={busy}>
      <legend>{t("Confirmar Clock Out")}</legend>
      <Checkbox isSelected={ans.tookAllBreaks} isDisabled={busy}
        onChange={value => setAns({ ...ans, tookAllBreaks: value })}>{t("Tomé mis descansos")}</Checkbox>
      <Checkbox isSelected={ans.injuryOrIncident} isDisabled={busy}
        onChange={value => setAns({ ...ans, injuryOrIncident: value })}>{t("Tuve un incidente")}</Checkbox>
      <Checkbox isSelected={ans.workedOffClock} isDisabled={busy}
        onChange={value => setAns({ ...ans, workedOffClock: value })}>{t("Trabajé tiempo sin registrar")}</Checkbox>
      <TextArea label={t("Nota")} mark="optional" maxLength={2000} isDisabled={busy}
        value={ans.comment} onChange={comment => setAns({ ...ans, comment })}/>
      <div className={s.homeClockActions}>
        <Button onClick={() => punch("CLOCK_OUT",
          { attestation: { ...ans, comment: ans.comment || undefined } })}>{t("Confirmar salida")}</Button>
        <Button variant="secondary" onClick={() => setAttest(false)}>{t("Cancelar")}</Button>
      </div>
      {(ans.injuryOrIncident || !ans.tookAllBreaks || ans.workedOffClock) && <p className={s.muted}>{t("RR. HH. recibirá una alerta para revisar la jornada.")}</p>}
    </fieldset>;
  // Horizonte (móvil): misma máquina de marcas, permisos y avisos; solo cambia la presentación.
  if (compact && horizonte?.phone) {
    const onBreak = st === "ON_BREAK" || st === "ON_MEAL";
    const query = '?empresa=' + encodeURIComponent(organizationId);
    return <HorizonteClock phase={st === "WORKING" ? "work" : onBreak ? "break" : st === "COMPLETED" ? "done" : "off"} meal={st === "ON_MEAL"}
      ready={!!status} busy={busy} todaySeconds={status ? status.workedMinutesSoFar * 60 : null}
      stretchSeconds={st === "WORKING" ? seconds : null} breakSeconds={onBreak ? seconds : null}
      shift={status?.shift} timezone={status?.timezone} events={status?.recentActivity ?? []} week={status?.week}
      primary={!open ? [{ label: "clockIn", icon: "checkin", disabled: !status, onPress: () => { void punch("CLOCK_IN"); } }]
        : onBreak ? [{ label: "resume", icon: "resume", disabled: resumeLocked, onPress: () => { void punch("BREAK_END"); } }]
        : [...(meal ? [{ label: "eat" as const, icon: "break", onPress: () => { void punch("BREAK_START", { breakKind: "UNPAID_MEAL", breakCode: meal.code }); } }] : []),
          ...(rest ? [{ label: "pauseCta" as const, icon: "break", onPress: () => { void punch("BREAK_START", { breakKind: "PAID_REST", breakCode: rest.code }); } }] : [])]}
      secondary={st === "WORKING" ? [{ label: "clockOut", icon: "checkout", onPress: () => setAttest(true) }] : []}
      notes={<>
        {msg && <p role="status" className={msg.ok ? s.ok : s.bad}>{msg.text}</p>}
        {resumeNote}{!attest && mealNote}
        {!!status?.alerts.length && <ul className={s.alerts}>{status.alerts.filter(a => !(resumeLocked && a.code === "BREAK_LOCKOUT")).map(a => <li key={a.code} className={`${s.alert} ${s["alert" + a.severity]}`}>{clockAlertText(locale, a.message, status.timezone)}</li>)}</ul>}
        {presenceEnabled && <p>{horizonteCopy(locale).camera}{presenceSites.length > 1 ? ` (${presenceSites.join(", ")})` : ""}</p>}
        {st === "WORKING" && !meal && !rest && <p>{horizonteCopy(locale).noBreaks}</p>}
        {unassignedQueueNotice}
        {queued > 0 && <p>{t("{x} marca(s) guardadas sin conexión; se sincronizarán al volver.", { x: queued })}</p>}
      </>}
      links={horizonte.variant === "dia" ? [
        { href: '/asistencia/historial' + query, label: "records", icon: "history" },
        { href: '/asistencia' + query + '#solicitudes-horas-extra', label: "overtime", icon: "approval" },
        ...(showTeam ? [{ href: '/asistencia/equipo' + query, label: "team" as const, icon: "team-connection" }] : []),
        { href: "/guias/registrar-asistencia", label: "guide", icon: "help" },
      ] : [
        { href: '/asistencia' + query, label: "history", icon: "attendance-overview" },
        ...(showTeam ? [{ href: '/asistencia/equipo' + query, label: "team" as const, icon: "team-connection" }] : []),
      ]}>
      {attestForm}
      {scanner}
    </HorizonteClock>;
  }
  if (compact) return (
    <section className={s.homeClock + " " + s.jornadaPulse} data-jornada-state={st} aria-label={t("Mi asistencia: control de jornada")} aria-busy={busy}>
      <div className={s.jornadaPulseHero}>
      <header className={s.homeClockHead}>
        <div className={s.jornadaPulseIntro}><p className={s.homeClockEyebrow}>{t("OPERACIÓN · MI JORNADA")}</p>
          <h2>{t("Mi jornada")}</h2>
          <p className={s.muted}>{t("Entrada, pausas y salida en un solo lugar.")}</p>
        </div>
        <span className={s.state} role="status">{status ? t(STATE_LABEL[st] ?? st) : t("Consultando…")}</span>
      </header>
      <div className={s.homeClockMain}>
        <div className={s.jornadaPulseTime}><span className={s.jornadaPulseTimeLabel}>{t("TIEMPO DEL SEGMENTO ACTIVO")}</span>
          <p className={s.homeClockTimer} aria-live="off">{open ? hms(seconds) : "00:00:00"}</p>
          {open && <p className={s.muted}>{t("{x} minutos pagables aproximados", { x: status?.workedMinutesSoFar ?? 0 })}</p>}
        </div>
        <JornadaTimeline shift={status?.shift} timezone={status?.timezone}/>
        <div className={s.homeClockActions}>
          {presenceEnabled && <p className={s.muted}>{t("Presence Shield · Escanea con tu cámara al registrar entrada o salida{x}.", { x: presenceSites.length>1?` (${presenceSites.join(", ")})`:"" })}</p>}
          {!open && <Button size="lg" disabled={busy || !status}
            onClick={() => punch("CLOCK_IN")} icon={<LineIcon kind="checkin" size={20}/>}>{t("Registrar entrada")}</Button>}
          {st === "WORKING" && <>
            {meal && <Button variant="secondary" size="lg" disabled={busy}
              onClick={() => punch("BREAK_START", { breakKind: "UNPAID_MEAL", breakCode: meal.code })} icon={<LineIcon kind="break" size={20}/>}>{t("Pausa / descanso")}</Button>}
            {rest && <Button variant="secondary" size="lg" disabled={busy}
              onClick={() => punch("BREAK_START", { breakKind: "PAID_REST", breakCode: rest.code })} icon={<LineIcon kind="break" size={20}/>}>{t("Descanso")}</Button>}
            <Button size="lg" disabled={busy} onClick={() => setAttest(true)} icon={<LineIcon kind="checkout" size={20}/>}>{t("Registrar salida")}</Button>
            {!meal && !rest && <span className={s.muted}>{t("Aún no hay descansos configurados para esta jornada.")}</span>}
          </>}
          {(st === "ON_BREAK" || st === "ON_MEAL") && <Button size="lg"
            disabled={busy || resumeLocked} onClick={() => punch("BREAK_END")} icon={<LineIcon kind="resume" size={20}/>}>{t("Finalizar pausa · Reanudar")}</Button>}
          {resumeNote}{mealNote}
          {msg && <p role="status" className={`${s.clockNote} ${msg.ok ? s.ok : s.bad}`}>{msg.text}</p>}
        </div>
      </div>
      </div>
      {attestForm}
      {scanner}
      <JornadaBento>
        <JornadaTile title={t("Mi tiempo")} icon="clock">
          <p className={s.commandValue}>{status ? hms(Math.max(0, Math.floor(status.workedMinutesSoFar * 60))) : "—"}</p>
          <p className={s.commandMuted}>{t("Tiempo pagable aproximado según el último cálculo del servidor.")}</p>
          <Link href={'/asistencia/historial?empresa=' + encodeURIComponent(organizationId)}>{t("Consultar mi historial")}</Link>
        </JornadaTile>
        <JornadaTile title={t("Mi semana")} icon="attendance-overview">
          {status?.week ? <JornadaWeek {...status.week}/> : <p className={s.commandMuted}>{t("Resumen semanal no disponible todavía.")}</p>}
        </JornadaTile>
        <JornadaTile title={t("Actividad de hoy")} icon="history">
          <p className={s.commandValue}>{status ? t(STATE_LABEL[st] ?? st) : t("Consultando…")}</p>
          <p className={s.commandMuted}>{queued > 0 ? t("Último estado conocido · marcas pendientes de sincronización.") : t("Último estado conocido.")}</p>
          {activity.length > 0 ? <JornadaEvents events={activity.slice(-6)} timezone={status?.timezone}/> : <p className={s.commandMuted}>{t("Sin marcas de sesión activa para mostrar.")}</p>}
          <Link href={'/asistencia?empresa=' + encodeURIComponent(organizationId)}>{t("Ver registros de asistencia")}</Link>
        </JornadaTile>
        <JornadaTile title={t("Alertas de jornada")} icon="bell">
          {status ? status.alerts.length ? <ul className={s.alerts}>{status.alerts.map(a => <li key={a.code} className={`${s.alert} ${s["alert" + a.severity]}`}>{clockAlertText(locale, a.message, status.timezone)}</li>)}</ul> : <p className={s.commandMuted}>{t("Sin alertas en el último estado recibido.")}</p> : <p className={s.commandMuted}>{t("Consultando avisos…")}</p>}
        </JornadaTile>
        {presenceEnabled && <JornadaTile title="Presence Shield" icon="administration">
          <p className={s.commandValue}>{t("Protección habilitada")}</p>
          <p className={s.commandMuted}>{t("Al registrar tu entrada o salida se abre la cámara para escanear el QR de tu sucursal.")}</p>
        </JornadaTile>}
        <JornadaTile title={t("Solicitudes")} icon="approval">
          <p className={s.commandMuted}>{t("Consulta el flujo de autorización y solicita tiempo extra antes de trabajarlo.")}</p>
          <Link href={'/asistencia?empresa=' + encodeURIComponent(organizationId) + '#solicitudes-horas-extra'}>{t("Gestionar horas extra")}</Link>
        </JornadaTile>
        <JornadaTile title={t("Nara · orientación")} icon="help">
          <p className={s.commandMuted}>{status?.alerts.length ? t("Revisa los avisos de tu jornada y consulta a tu responsable si necesitas aclararlos.") : queued > 0 ? t("Al recuperar la conexión, tus marcas pendientes se sincronizarán.") : t("Consulta las reglas de descanso y horario asignadas por tu empresa.")}</p>
          <Link href="/guias/registrar-asistencia">{t("Guía de asistencia")}</Link>
        </JornadaTile>
      </JornadaBento>
      {unassignedQueueNotice}
      {queued > 0 && <p className={s.muted}>{t("{x} marca(s) guardadas sin conexión; se sincronizarán al volver.", { x: queued })}</p>}
      <footer className={s.homeClockFooter}>
        <Link href={'/asistencia?empresa=' + encodeURIComponent(organizationId)}><span className={s.jornadaPulseLinkIcon}><LineIcon kind="attendance-overview" size={20}/></span><span>{t("Mi asistencia")}</span><LineIcon kind="navigate" size={16}/></Link>
        {showTeam && <Link href={'/asistencia/equipo?empresa=' + encodeURIComponent(organizationId)}><span className={s.jornadaPulseLinkIcon}><LineIcon kind="team-connection" size={20}/></span><span>{t("Mi equipo")}</span><LineIcon kind="navigate" size={16}/></Link>}
      </footer>
    </section>
  );
  return (
    <section className={`${s.panel} ${s.clock}`} aria-labelledby="checada" aria-busy={busy}>
      <h2 id="checada" style={{ margin: 0 }}>{t("Checada")}</h2>
      <p><span className={s.state}>{t(STATE_LABEL[st] ?? st)}</span></p>
      <p className={s.timer} aria-live="off" data-idle={open?undefined:"true"}>{open ? hms(seconds) : "00:00:00"}</p>
      {status?.shift && <p className={s.muted}>{t("Turno: {x} – {y}", { x: new Date(status.shift.startUtc).toLocaleTimeString(clockTimeLocale(locale), { timeStyle: "short" }), y: new Date(status.shift.endUtc).toLocaleTimeString(clockTimeLocale(locale), { timeStyle: "short" }) })}</p>}
      {open && <p className={s.muted}>{t("Llevas {x} h {y} min pagables hoy.", { x: Math.floor((status?.workedMinutesSoFar ?? 0) / 60), y: (status?.workedMinutesSoFar ?? 0) % 60 })}</p>}
      {!!status?.alerts.length && <ul className={s.alerts}>{status.alerts.filter(a => !(resumeLocked && a.code === "BREAK_LOCKOUT")).map(a => <li key={a.code} className={`${s.alert} ${s["alert" + a.severity]}`}>{clockAlertText(locale, a.message, status.timezone)}</li>)}</ul>}
      {presenceEnabled&&<p className={s.muted}>{t("Presence Shield · Escanea con tu cámara al registrar entrada o salida{x}.", { x: "" })}</p>}
      {!open && <Button size="lg" disabled={busy} onClick={() => punch("CLOCK_IN")}>{t("Registrar entrada")}</Button>}
      {st === "WORKING" && !attest && (
        <div className={s.row} style={{ justifyContent: "center" }}>
          {meal && <Button disabled={busy} onClick={() => punch("BREAK_START", { breakKind: "UNPAID_MEAL", breakCode: meal.code })}>{t("Iniciar comida")}</Button>}
          {rest && <Button variant="secondary" disabled={busy} onClick={() => punch("BREAK_START", { breakKind: "PAID_REST", breakCode: rest.code })}>{t("Descanso pagado")}</Button>}
          <Button variant="secondary" disabled={busy} onClick={() => setAttest(true)}>{t("Registrar salida")}</Button>
        </div>)}
      {(st === "ON_BREAK" || st === "ON_MEAL") && <Button size="lg" disabled={busy || resumeLocked} onClick={() => punch("BREAK_END")}>{t("Regresar a trabajar")}</Button>}
      {resumeNote}{!attest && mealNote}
      {attest && (
        <fieldset className={s.form + " gui-form " + s.attestCard}>
          <legend className={s.name}>{t("Antes de salir")}</legend>
          <Checkbox isSelected={ans.tookAllBreaks} isDisabled={busy} onChange={value => setAns({ ...ans, tookAllBreaks: value })}>{t("Pude tomar todos mis descansos")}</Checkbox>
          <Checkbox isSelected={ans.injuryOrIncident} isDisabled={busy} onChange={value => setAns({ ...ans, injuryOrIncident: value })}>{t("Tuve un accidente o incidente")}</Checkbox>
          <Checkbox isSelected={ans.workedOffClock} isDisabled={busy} onChange={value => setAns({ ...ans, workedOffClock: value })}>{t("Trabajé tiempo sin registrar")}</Checkbox>
          <TextArea label={t("Comentario")} mark="optional" maxLength={2000} isDisabled={busy} value={ans.comment} onChange={comment => setAns({ ...ans, comment })} />
          <div className={s.row}><Button disabled={busy} onClick={() => punch("CLOCK_OUT", { attestation: { ...ans, comment: ans.comment || undefined } })}>{t("Confirmar salida")}</Button><Button variant="secondary" onClick={() => setAttest(false)}>{t("Cancelar")}</Button></div>
          {(ans.injuryOrIncident || !ans.tookAllBreaks || ans.workedOffClock) && <p className={s.muted}>{t("RR. HH. recibirá un aviso prioritario para revisar tu jornada.")}</p>}
        </fieldset>)}
      {scanner}
      {unassignedQueueNotice}
      {queued > 0 && <p className={s.muted}>{t("{x} marca(s) pendientes de sincronizar.", { x: queued })}</p>}
      {msg && <p role="status" className={msg.ok ? s.ok : s.bad}>{msg.text}</p>}
    </section>
  );
}

const NEXT: Record<string, (x: Record<string, unknown>) => string> = { CLOCK_IN: () => "WORKING", BREAK_START: x => (x.breakKind === "UNPAID_MEAL" ? "ON_MEAL" : "ON_BREAK"), BREAK_END: () => "WORKING", CLOCK_OUT: () => "COMPLETED" };
const REJECT: Record<string, string> = {
  PRESENCE_QR_REQUIRED:"Escanea el código QR vigente de tu oficina antes de registrar entrada o salida.",
  PRESENCE_QR_EXPIRED:"El QR venció. Escanea el código actual de tu oficina.",
  PRESENCE_QR_REPLAYED:"Este QR ya se utilizó para otro fichaje tuyo. Escanea uno nuevo.",
  PRESENCE_GPS_REQUIRED:"Activa la ubicación de tu teléfono para comprobar que estás en la oficina.",
  PRESENCE_GPS_INACCURATE:"No fue posible confirmar tu posición. Busca mejor señal de GPS.",
  PRESENCE_OUTSIDE_RADIUS:"Tu ubicación está fuera del radio permitido de esta oficina.",
  PRESENCE_OFFICE_LOCATION_MISSING:"La sucursal todavía no tiene un punto GPS autorizado.",
  BRANCH_NOT_AUTHORIZED:"Ese centro no está autorizado para tus fichajes. Escanea el QR de uno de tus centros autorizados.",
  BRANCH_PRESENCE_NOT_CONFIGURED:"Ese centro todavía no tiene Presence Shield activo. Avisa a tu administrador.",
  PRESENCE_POLICY_UNAVAILABLE:"Tu política de presencia no está configurada correctamente. Avisa a tu administrador.",
  INVALID_AUTHORIZED_BRANCH:"Uno de tus centros autorizados ya no existe. Avisa a tu administrador.",
  OFFLINE_EVIDENCE_TOO_RECENT:"No se pudo demostrar que la marca ocurrió sin conexión.",
  CLOCK_IN_TOO_EARLY: "Aún es muy temprano para registrar tu entrada.", REST_PERIOD_NOT_MET: "No ha pasado el descanso mínimo desde tu última salida.",
  BREAK_LOCKOUT_ACTIVE: "Todavía no se cumple el tiempo mínimo de tu descanso.", OUTSIDE_GEOFENCE: "Estás fuera de la zona autorizada.", GPS_REQUIRED: "Activa tu ubicación para registrar.",
  GPS_ACCURACY_TOO_LOW: "La precisión del GPS es muy baja; intenta al aire libre.", MOCK_LOCATION_BLOCKED: "Se detectó una ubicación simulada.", BIOMETRIC_MISMATCH: "La verificación biométrica no coincide.",
  INVALID_TRANSITION: "Esa acción no corresponde a tu estado actual.", DEVICE_CLOCK_AHEAD: "La hora de tu dispositivo está adelantada.", WIFI_NOT_AUTHORIZED: "Conéctate a la red Wi-Fi autorizada.", IP_NOT_AUTHORIZED: "Tu red no está autorizada para registrar.",
};
