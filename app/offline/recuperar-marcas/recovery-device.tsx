"use client";
import LocalizedClient from "../../components/localization/client";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Button } from "../../ui";
import s from "../../asistencia/asistencia.module.css";

const UUID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
const QUEUE = new RegExp(`^tt-queue:(${UUID}):(${UUID})$`, "i");
const RECEIPTS = "tt-offline-recovery-receipts";
type Queue = { key: string; organizationId: string; employeeId: string; count: number; first: string | null; last: string | null };
type Receipt = { id: string; organizationId: string; punchCount: number; at: string };

const ERRORS: Record<string, string> = {
  EMPLOYEE_ACTIVE: "Tu acceso a esta empresa sigue activo. Abre Asistencia con conexión para sincronizar estas marcas normalmente.",
  NOT_AN_EMPLOYEE: "Estas marcas no corresponden a la ficha de tu cuenta. Inicia sesión con la cuenta con la que se registraron o pide ayuda a Recursos Humanos.",
  OFFLINE_RECOVERY_LIMIT: "Ya tienes cinco envíos pendientes de revisión en esta empresa. Espera la revisión de Recursos Humanos.",
  RATE_LIMITED: "Hiciste demasiados intentos. Espera unos minutos y vuelve a intentar.",
  AUTH_REQUIRED: "Tu sesión terminó. Inicia sesión de nuevo.",
  TOO_MANY_PUNCHES: "Hay más de 200 marcas guardadas. Pide a Recursos Humanos que las revise directamente en este dispositivo.",
};
const readList = (key: string): unknown[] => { try { const v = JSON.parse(localStorage.getItem(key) ?? "[]"); return Array.isArray(v) ? v : []; } catch { return []; } };
const when = (iso: string | null) => iso ? new Date(iso).toLocaleString("es-MX", { dateStyle: "medium", timeStyle: "short" }) : "—";

function scan(): Queue[] {
  const found: Queue[] = [];
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i);
    const match = key ? QUEUE.exec(key) : null;
    if (!key || !match) continue;
    const punches = readList(key);
    if (!punches.length) continue;
    const times = punches.map(p => (p as { recordedAtUtc?: unknown }).recordedAtUtc).filter((t): t is string => typeof t === "string").sort();
    found.push({ key, organizationId: match[1], employeeId: match[2], count: punches.length, first: times[0] ?? null, last: times[times.length - 1] ?? null });
  }
  return found.sort((a, b) => a.key.localeCompare(b.key));
}

export function OfflineRecoveryDevice() {
  const [queues, setQueues] = useState<Queue[] | null>(null);
  const [receipts, setReceipts] = useState<Receipt[]>([]);
  const [pending, setPending] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const refresh = useCallback(() => {
    try { setQueues(scan()); setReceipts(readList(RECEIPTS) as Receipt[]); }
    catch { setQueues([]); setMsg({ ok: false, text: "Este navegador no permite leer los datos guardados en el dispositivo." }); }
  }, []);
  useEffect(() => { refresh(); }, [refresh]);

  async function submit(queue: Queue) {
    setPending(queue.key); setMsg(null);
    const punches = readList(queue.key);
    try {
      const r = await fetch("/api/v1/punches/offline-recovery", {
        method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ organizationId: queue.organizationId, expectedEmployeeId: queue.employeeId, punches }),
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) {
        setMsg({ ok: false, text: (ERRORS[d.error] ?? "No se pudieron enviar las marcas.") + " Las marcas siguen guardadas en este dispositivo." });
        return;
      }
      const receipt: Receipt = { id: d.id, organizationId: queue.organizationId, punchCount: d.punchCount, at: new Date().toISOString() };
      // Remove only what was sent: a mark added meanwhile in another tab stays for a later submission.
      const sent = new Set(punches.map(p => (p as { clientPunchId?: string }).clientPunchId));
      const remaining = readList(queue.key).filter(p => !sent.has((p as { clientPunchId?: string }).clientPunchId));
      try {
        localStorage.setItem(RECEIPTS, JSON.stringify([receipt, ...(readList(RECEIPTS) as Receipt[])].slice(0, 20)));
        if (remaining.length) localStorage.setItem(queue.key, JSON.stringify(remaining)); else localStorage.removeItem(queue.key);
      } catch { /* the server copy is already stored; a later retry replays the same folio */ }
      setMsg({ ok: true, text: `${d.replayed ? "Ya habías enviado estas marcas" : "Marcas enviadas a Recursos Humanos"}. Folio ${String(d.id).slice(0, 8)} · ${d.punchCount} marca(s) pendientes de revisión.` });
      refresh();
    } catch {
      setMsg({ ok: false, text: "Sin conexión. Las marcas siguen guardadas en este dispositivo; vuelve a intentarlo con internet." });
    } finally { setPending(null); }
  }

  return <LocalizedClient><>
    <section className={s.panel} aria-labelledby="marcas-dispositivo">
      <h2 id="marcas-dispositivo">Marcas guardadas en este dispositivo</h2>
      {queues === null ? <p className={s.muted}>Revisando este dispositivo…</p> :
        queues.length === 0 ? <p className={s.empty}>Este dispositivo no tiene marcas pendientes de enviar.</p> :
        <ul className={s.list}>{queues.map(q => <li key={q.key}>
          <div>
            <p className={s.name}>{q.count} marca(s) · Empresa {q.organizationId.slice(0, 8)}</p>
            <p className={s.muted}>Primera: {when(q.first)} · Última: {when(q.last)}</p>
          </div>
          <Button onClick={() => void submit(q)} disabled={pending !== null}>{pending === q.key ? "Enviando…" : "Enviar a Recursos Humanos"}</Button>
        </li>)}</ul>}
      {msg && <p role={msg.ok ? "status" : "alert"} className={msg.ok ? s.ok : s.bad}>{msg.text}</p>}
      <p className={s.muted}>Solo se envían las marcas registradas con tu cuenta. Recursos Humanos decide cómo se consideran; enviar no equivale a registrar una entrada o salida. No borres los datos del navegador hasta ver el folio.</p>
    </section>
    {receipts.length > 0 && <section className={s.panel} aria-labelledby="envios-recientes">
      <h2 id="envios-recientes">Envíos recientes de este dispositivo</h2>
      <ul className={s.list}>{receipts.map(r => <li key={r.id}><span>Folio {r.id.slice(0, 8)} · {r.punchCount} marca(s)</span><span className={s.muted}>{when(r.at)}</span></li>)}</ul>
    </section>}
    <p><Link className={s.btnGhost} href="/guias/modo-sin-conexion">Guía: qué pasa si me quedo sin conexión</Link></p>
  </></LocalizedClient>;
}
