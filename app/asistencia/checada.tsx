"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import LineIcon from "../components/line-icon";
import { explain } from "./api";
import {punchQueueKey,readPunchQueue,appendPunch,acknowledgePunches,hasLegacyPunchQueue,updatePunchQueue} from "../../lib/time-tracking/offline-queue";
import s from "./asistencia.module.css";

type Alert = { code: string; severity: "INFO" | "WARNING" | "CRITICAL"; message: string };
type Status = { state: string; timerSeconds: number; workedMinutesSoFar: number; alerts: Alert[]; shift: { startUtc: string; endUtc: string } | null; rules: { breaks: { code: string; kind: string }[] } };
type Punch = Record<string, unknown> & { clientPunchId: string; type: string };

const STATE_LABEL: Record<string, string> = { OUT_OF_SHIFT: "Fuera de turno", WORKING: "Trabajando", ON_BREAK: "En descanso", ON_MEAL: "En comida", COMPLETED: "Jornada terminada", AUTO_CLOSED_ANOMALY: "Cerrada automáticamente" };
const pad = (n: number) => String(n).padStart(2, "0");
const hms = (sec: number) => `${pad(Math.floor(sec / 3600))}:${pad(Math.floor((sec % 3600) / 60))}:${pad(sec % 60)}`;
// Identificador del arranque de esta pestaña + reloj monotónico (performance.now) para detectar relojes alterados.
const BOOT = typeof crypto !== "undefined" && "randomUUID" in crypto ? `web-${crypto.randomUUID()}` : `web-${Date.now()}`;

async function position(): Promise<{ lat: number; lng: number; accuracyMeters: number } | null> {
  if (typeof navigator === "undefined" || !navigator.geolocation) return null;
  return new Promise(res => navigator.geolocation.getCurrentPosition(p => res({ lat: p.coords.latitude, lng: p.coords.longitude, accuracyMeters: Math.round(p.coords.accuracy) }), () => res(null), { enableHighAccuracy: true, timeout: 8000, maximumAge: 30000 }));
}

export function Checada({ organizationId, userId, compact = false, showTeam = false }: {
  organizationId: string; userId:string; compact?: boolean; showTeam?: boolean
}) {
  const queueKey = punchQueueKey(organizationId,userId);
  const [status, setStatus] = useState<Status | null>(null);
  const [seconds, setSeconds] = useState(0);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [queued, setQueued] = useState(0);
  const [syncing,setSyncing]=useState(false);
  const [presenceEnabled,setPresenceEnabled]=useState(false);
  const [presenceQr,setPresenceQr]=useState(false);
  const [attest, setAttest] = useState(false);
  const [ans, setAns] = useState({ tookAllBreaks: true, injuryOrIncident: false, workedOffClock: false, comment: "" });
  const [legacy,setLegacy]=useState(false);
  const [identityBlocked,setIdentityBlocked]=useState(false);
  const [hasUnsaved,setHasUnsaved]=useState(false);
  const unsaved=useRef<Punch|null>(null);
  const flushing = useRef(false);
  const punching = useRef(false);

  const load = useCallback(async () => {
    try {
      const r = await fetch(`/api/v1/employees/me/shift-status?organizationId=${organizationId}`, { credentials: "same-origin", cache: "no-store",headers:{"X-Garciloga-Actor":userId} });
      if (!r.ok){
        const d=await r.json().catch(()=>({}));
        if(r.status===401||r.status===403||d.error==='ATTENDANCE_ACTOR_MISMATCH'){setStatus(null);setSeconds(0);setIdentityBlocked(true);}
        return setMsg({ok:false,text:explain(d.error)});
      }
      const d = await r.json() as Status; setStatus(d); setSeconds(d.timerSeconds);setIdentityBlocked(false);
    } catch { setMsg({ ok: false, text: "Sin conexión: mostramos tu último estado conocido." }); }
  }, [organizationId,userId]);

  const send = useCallback(async (punches: Punch[], offline: boolean) => {
    const r = await fetch("/api/v1/punches", { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ organizationId, expectedUserId:userId, offlineQueueVersion:2, isOfflineSync: offline, deviceBootId: BOOT, deviceUptimeAtSendMs: Math.round(performance.now()), punches }) });
    const d = await r.json().catch(() => ({}));
    return { ok: r.ok, d };
  }, [organizationId,userId]);

  const flush = useCallback(async () => {
    if(flushing.current||punching.current)return;
    flushing.current=true;
    let rejected=0,provisional=0;
    try{
      setLegacy(hasLegacyPunchQueue(localStorage,organizationId));
      const initial=readPunchQueue(localStorage,queueKey);setQueued(initial.length);
      if(!initial.length||!navigator.onLine)return;
      setSyncing(true);setMsg({ok:true,text:"Sincronizando marcas pendientes…"});
      while(navigator.onLine){
        const batch=readPunchQueue(localStorage,queueKey).slice(0,50);
        if(!batch.length)break;
        const {ok,d}=await send(batch as Punch[],true);
        if(!ok){
          if(d.error==='ATTENDANCE_ACTOR_MISMATCH'){setStatus(null);setSeconds(0);setIdentityBlocked(true);}
          setMsg({ok:false,text:explain(d.error)+" Tus marcas siguen guardadas en este dispositivo."});return;
        }
        const ack=await updatePunchQueue(queueKey,()=>acknowledgePunches(localStorage,queueKey,batch,d.results));
        rejected+=ack.rejected;setQueued(ack.remaining);
        const sentIds=new Set(batch.map(p=>p.clientPunchId));
        provisional+=(d.results??[]).filter((r:{clientPunchId:string;status:string;presence?:string})=>sentIds.has(r.clientPunchId)&&["ACCEPTED","DUPLICATE"].includes(r.status)&&r.presence==="PROVISIONAL").length;
        if(!ack.complete){setMsg({ok:false,text:"Falta confirmar parte del envío. Conservamos las marcas sin confirmación; puedes reintentar."});return;}
        if(!ack.remaining)break;
      }
      setMsg(rejected?{ok:false,text:`Se sincronizaron tus marcas; ${rejected} fueron rechazadas.`}:{ok:true,text:provisional?`${provisional} entrada(s) provisional(es) sincronizadas. Están pendientes de revisión de RH.`:"Marcas sin conexión sincronizadas."});
      await load();
    }catch(e){setMsg({ok:false,text:e instanceof Error&&e.message==='OFFLINE_QUEUE_UNREADABLE'?explain(e.message):"No pudimos completar la sincronización. Las marcas pendientes se conservan para reintentar."});}
    finally{flushing.current=false;setSyncing(false);}
  }, [organizationId,queueKey,send,load]);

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
    if(punching.current||flushing.current)return;
    punching.current=true;setBusy(true);setMsg({ok:true,text:"Registrando marca…"});
    let p:Punch|null=unsaved.current;
    try{
      if(!p){
        const geo=await position();
        const presenceToken=type==="CLOCK_IN"&&typeof window!=="undefined"
          ?new URLSearchParams(window.location.search).get("presenceToken"):null;
        p={presenceToken,clientPunchId:crypto.randomUUID(),type,recordedAtUtc:new Date().toISOString(),timezoneOffsetMinutes:-new Date().getTimezoneOffset(),ianaTimezone:Intl.DateTimeFormat().resolvedOptions().timeZone,geo,monotonicUptimeMs:Math.round(performance.now()),deviceBootId:BOOT,...extra};
      }
      if(!navigator.onLine)throw Error('offline');
      const {ok,d}=await send([p],false);
      if(!ok){
        if(d.error==='ATTENDANCE_ACTOR_MISMATCH'){setStatus(null);setSeconds(0);setIdentityBlocked(true);}
        setMsg({ok:false,text:explain(d.error)});return;
      }
      const res=d.results?.find((r:{clientPunchId:string})=>r.clientPunchId===p!.clientPunchId);
      if(!res||!['ACCEPTED','DUPLICATE','REJECTED'].includes(res.status))throw Error('UNCONFIRMED_PUNCH');
      unsaved.current=null;setHasUnsaved(false);
      if(res.status==='REJECTED')setMsg({ok:false,text:REJECT[res.code]??`Marca rechazada (${res.code}).`});
      else setMsg({ok:true,text:res.presence==="PROVISIONAL"
        ?"Entrada provisional registrada; RR. HH. debe revisar la presencia."
        :res.presence==="VERIFIED"?"Presencia validada con GPS + QR. Entrada registrada."
        :res.flags?.length?"Marca registrada; quedó marcada para revisión.":"Marca registrada."});
      await load();
    }catch{
      if(p){
        try{
          const count=await updatePunchQueue(queueKey,()=>appendPunch(localStorage,queueKey,p!));setQueued(count);unsaved.current=null;setHasUnsaved(false);
          setMsg({ok:true,text:navigator.onLine?"La marca no pudo confirmarse. Se guardó en este dispositivo para reintentar.":"Sin conexión: guardamos tu marca en este dispositivo y la enviaremos al reconectar."});
          setStatus(st=>st?{...st,state:NEXT[p!.type]?.(p!)??st.state}:st);
        }catch{
          unsaved.current=p;setHasUnsaved(true);
          setMsg({ok:false,text:"No pudimos guardar la marca en este dispositivo. Mantén esta pantalla abierta y reintenta; todavía no está confirmada."});
        }
      }else setMsg({ok:false,text:"No pudimos preparar la marca. Intenta de nuevo."});
    }finally{punching.current=false;setBusy(false);setAttest(false);}
  }
  const recovery=<>
    {legacy&&<p role="status" className={s.muted}>Hay marcas antiguas sin autor verificable en este dispositivo. Se conservan sin enviarse. Solicita su revisión a tu administrador mediante una corrección de asistencia.</p>}
    {hasUnsaved&&<button type="button" className={s.btnGhost} disabled={busy||syncing} onClick={()=>void punch(unsaved.current?.type??"CLOCK_IN")}>Reintentar marca pendiente</button>}
    {queued>0&&<button type="button" className={s.btnGhost} disabled={busy||syncing||hasUnsaved||identityBlocked} onClick={()=>void flush()}>Reintentar sincronización</button>}
  </>;

  const st = status?.state ?? "OUT_OF_SHIFT";
  const open = st === "WORKING" || st === "ON_BREAK" || st === "ON_MEAL";
  const meal = status?.rules.breaks.find(b => b.kind === "UNPAID_MEAL"), rest = status?.rules.breaks.find(b => b.kind === "PAID_REST");
  if (compact) return (
    <section className={s.homeClock + " " + s.jornadaPulse} data-jornada-state={st} aria-label="Mi asistencia: control de jornada" aria-busy={busy||syncing}>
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
          {!open && presenceEnabled && <p className={s.muted}>
            Presence Shield · {presenceQr?"QR leído. Registra tu entrada antes de que venza.":"Escanea el QR de la oficina y activa la ubicación."}
          </p>}
          {!open && <button type="button" className={s.btn} disabled={busy || syncing || hasUnsaved || identityBlocked || !status}
            onClick={() => punch("CLOCK_IN")}>Registrar entrada</button>}
          {st === "WORKING" && <>
            {meal && <button type="button" className={s.btnGhost} disabled={busy||syncing||hasUnsaved||identityBlocked}
              onClick={() => punch("BREAK_START", { breakKind: "UNPAID_MEAL", breakCode: meal.code })}>Pausa / descanso</button>}
            {rest && <button type="button" className={s.btnGhost} disabled={busy||syncing||hasUnsaved||identityBlocked}
              onClick={() => punch("BREAK_START", { breakKind: "PAID_REST", breakCode: rest.code })}>Descanso</button>}
            <button type="button" className={s.btn} disabled={busy||syncing||hasUnsaved||identityBlocked} onClick={() => setAttest(true)}>Registrar salida</button>
            {!meal && !rest && <span className={s.muted}>Aún no hay descansos configurados para esta jornada.</span>}
          </>}
          {(st === "ON_BREAK" || st === "ON_MEAL") && <button type="button" className={s.btn}
            disabled={busy||syncing||hasUnsaved||identityBlocked} onClick={() => punch("BREAK_END")}>Finalizar pausa · Reanudar</button>}
        </div>
      </div>
      {attest && st === "WORKING" && <fieldset className={s.homeClockAttest} disabled={busy||syncing||hasUnsaved||identityBlocked}>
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
      {recovery}
      {msg && <p role="status" className={msg.ok ? s.ok : s.bad}>{msg.text}</p>}
      <footer className={s.homeClockFooter}>
        <Link href={'/asistencia?empresa=' + encodeURIComponent(organizationId)}><span className={s.jornadaPulseLinkIcon}><LineIcon kind="clock" size={20}/></span><span>Mi asistencia</span></Link>
        {showTeam && <Link href={'/asistencia/equipo?empresa=' + encodeURIComponent(organizationId)}><span className={s.jornadaPulseLinkIcon}><LineIcon kind="team" size={20}/></span><span>Mi equipo</span></Link>}
      </footer>
    </section>
  );
  return (
    <section className={`${s.panel} ${s.clock}`} aria-labelledby="checada" aria-busy={busy||syncing}>
      <h2 id="checada" style={{ margin: 0 }}>Checada</h2>
      <p><span className={s.state}>{STATE_LABEL[st] ?? st}</span></p>
      <p className={s.timer} aria-live="off" data-idle={open?undefined:"true"}>{open ? hms(seconds) : "00:00:00"}</p>
      {status?.shift && <p className={s.muted}>Turno: {new Date(status.shift.startUtc).toLocaleTimeString("es-MX", { timeStyle: "short" })} – {new Date(status.shift.endUtc).toLocaleTimeString("es-MX", { timeStyle: "short" })}</p>}
      {open && <p className={s.muted}>Llevas {Math.floor((status?.workedMinutesSoFar ?? 0) / 60)} h {(status?.workedMinutesSoFar ?? 0) % 60} min pagables hoy.</p>}
      {!!status?.alerts.length && <ul className={s.alerts}>{status.alerts.map(a => <li key={a.code} className={`${s.alert} ${s["alert" + a.severity]}`}>{a.message}</li>)}</ul>}
      {!open && presenceEnabled&&<p className={s.muted}>
        Presence Shield · {presenceQr?"QR de oficina leído; confirma dentro de su vigencia.":"Escanea primero el QR de la oficina y activa la ubicación."}
      </p>}
      {!open && <button className={s.btnBig} disabled={busy||syncing||hasUnsaved||identityBlocked} onClick={() => punch("CLOCK_IN")}>Registrar entrada</button>}
      {st === "WORKING" && !attest && (
        <div className={s.row} style={{ justifyContent: "center" }}>
          {meal && <button className={s.btn} disabled={busy||syncing||hasUnsaved||identityBlocked} onClick={() => punch("BREAK_START", { breakKind: "UNPAID_MEAL", breakCode: meal.code })}>Iniciar comida</button>}
          {rest && <button className={s.btnGhost} disabled={busy||syncing||hasUnsaved||identityBlocked} onClick={() => punch("BREAK_START", { breakKind: "PAID_REST", breakCode: rest.code })}>Descanso pagado</button>}
          <button className={s.btnGhost} disabled={busy||syncing||hasUnsaved||identityBlocked} onClick={() => setAttest(true)}>Registrar salida</button>
        </div>)}
      {(st === "ON_BREAK" || st === "ON_MEAL") && <button className={s.btnBig} disabled={busy||syncing||hasUnsaved||identityBlocked} onClick={() => punch("BREAK_END")}>Regresar a trabajar</button>}
      {attest && (
        <fieldset className={s.form} disabled={busy||syncing||hasUnsaved||identityBlocked} style={{ textAlign: "left", border: "1px solid var(--line)", borderRadius: 14, padding: 14 }}>
          <legend className={s.name}>Antes de salir</legend>
          <label><input type="checkbox" checked={ans.tookAllBreaks} onChange={e => setAns({ ...ans, tookAllBreaks: e.target.checked })} /> Pude tomar todos mis descansos</label>
          <label><input type="checkbox" checked={ans.injuryOrIncident} onChange={e => setAns({ ...ans, injuryOrIncident: e.target.checked })} /> Tuve un accidente o incidente</label>
          <label><input type="checkbox" checked={ans.workedOffClock} onChange={e => setAns({ ...ans, workedOffClock: e.target.checked })} /> Trabajé tiempo sin registrar</label>
          <textarea className={s.input} maxLength={2000} placeholder="Comentario (opcional)" value={ans.comment} onChange={e => setAns({ ...ans, comment: e.target.value })} />
          <div className={s.row}><button className={s.btn} disabled={busy||syncing||hasUnsaved||identityBlocked} onClick={() => punch("CLOCK_OUT", { attestation: { ...ans, comment: ans.comment || undefined } })}>Confirmar salida</button><button className={s.btnGhost} onClick={() => setAttest(false)}>Cancelar</button></div>
          {(ans.injuryOrIncident || !ans.tookAllBreaks || ans.workedOffClock) && <p className={s.muted}>RR. HH. recibirá un aviso prioritario para revisar tu jornada.</p>}
        </fieldset>)}
      {queued > 0 && <p className={s.muted}>{queued} marca(s) pendientes de sincronizar.</p>}
      {recovery}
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
