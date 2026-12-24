"use client";
import { useCallback, useEffect, useState } from "react";
import s from "../asistencia.module.css";
import { useLanguage } from "../../components/localization/provider";
import { teamAttendanceText } from "../../../lib/horizonte/team-attendance";
import { clockTimeLocale } from "../../../lib/horizonte/clock-panel";
import { Button, TextField } from "../../ui";

type RecoveryPunch = { clientPunchId: string; type: string; recordedAtUtc: string; breakKind: string | null; ianaTimezone: string | null; geo: { accuracyMeters: number | null } | null };
type Item = { id: string; employeeName: string; self: boolean; punchCount: number; firstRecordedAt: string; lastRecordedAt: string; fingerprint: string; submittedAt: string; punches: RecoveryPunch[] };
const TYPE: Record<string, string> = { CLOCK_IN: "Entrada", BREAK_START: "Inicio de pausa", BREAK_END: "Fin de pausa", JOB_SWITCH: "Cambio de actividad", CLOCK_OUT: "Salida" };
const ERRORS: Record<string, string> = {
  COMMENT_REQUIRED: "Escribe un motivo de al menos cinco caracteres.",
  ALREADY_REVIEWED: "Otra persona ya registró la decisión de este envío.",
  SELF_REVIEW_FORBIDDEN: "Otro administrador debe revisar tus propias marcas.",
  FORBIDDEN: "Solo el responsable o un administrador de la empresa puede decidir.",
};
export function OfflineRecoveryInbox({ organizationId, canEdit, timeZone }: { organizationId: string; canEdit: boolean; timeZone: string }) {
  const { locale } = useLanguage(), t = teamAttendanceText(locale);
  const when = (iso: string, zone: string) => new Date(iso).toLocaleString(clockTimeLocale(locale), { dateStyle: "medium", timeStyle: "short", timeZone: zone });
  const [items, setItems] = useState<Item[]>([]);
  const [total, setTotal] = useState<number | null>(null);
  const [cursor, setCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true), [error, setError] = useState("");
  const [notes, setNotes] = useState<Record<string, string>>({}), [pending, setPending] = useState<string | null>(null);
  const load = useCallback(async (after: string | null) => {
    setLoading(true);
    try {
      const r = await fetch(`/api/v1/punches/offline-recovery?organizationId=${encodeURIComponent(organizationId)}${after ? "&cursor=" + encodeURIComponent(after) : ""}`, { credentials: "same-origin", cache: "no-store" });
      const j = await r.json();
      if (!r.ok) throw new Error();
      setItems(prev => after ? [...prev, ...j.items] : j.items); setCursor(j.nextCursor); if (!after) setTotal(j.total); setError("");
    } catch { setError(t("No fue posible cargar los envíos pendientes.")); }
    finally { setLoading(false); }
  }, [organizationId, t]);
  useEffect(() => { void load(null); }, [load]);

  async function decide(item: Item, decision: "RESOLVED" | "DISMISSED") {
    const comment = (notes[item.id] ?? "").trim();
    if (comment.length < 5) { setError(t(ERRORS.COMMENT_REQUIRED)); return; }
    setPending(item.id);
    try {
      const r = await fetch(`/api/v1/punches/offline-recovery/${item.id}/review`, { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ organizationId, decision, comment }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) { setError(t(ERRORS[j.error] ?? t("No se pudo registrar la decisión."))); return; }
      setError(""); await load(null);
    } catch { setError(t("No se pudo registrar la decisión.")); }
    finally { setPending(null); }
  }

  return <section className={s.panel} aria-labelledby="recuperacion-offline">
    <h2 id="recuperacion-offline">{t("Marcas sin conexión de personas dadas de baja")} ({total ?? (loading ? "…" : "—")})</h2>
    <p className={s.muted}>{t("Marcas que un dispositivo conservaba cuando la persona perdió acceso. Son evidencia: registrar la decisión no crea entradas ni salidas ni cambia horas o nómina. Documenta cualquier ajuste (por ejemplo, en el finiquito) en el motivo.")}</p>
    {error && <p role="alert" className={s.bad}>{error}</p>}
    {!loading && !error && items.length === 0 && <p className={s.empty}>{t("No hay envíos pendientes de revisión.")}</p>}
    {total !== null && items.length < total && <p className={s.muted}>{t("Se muestran {x} de {y} envíos.", { x: items.length, y: total })}</p>}
    <ul className={s.list}>{items.map(item => <li key={item.id}>
      <div style={{ flex: 1, minWidth: 0 }}>
        <p className={s.name}>{item.employeeName} · {t("{x} marca(s)", { x: item.punchCount })}</p>
        <p className={s.muted}>{t("Del {x} al {y}", { x: when(item.firstRecordedAt, timeZone), y: when(item.lastRecordedAt, timeZone) })} · {t("Enviado {x}", { x: when(item.submittedAt, timeZone) })} · {t("Huella {x}", { x: item.fingerprint })}</p>
        <details><summary>{t("Ver marcas")}</summary>
          <ul>{item.punches.map(p => <li key={p.clientPunchId}>{t(TYPE[p.type] ?? p.type)} · {when(p.recordedAtUtc, timeZone)} ({t("hora del dispositivo")}{p.ianaTimezone ? `, ${p.ianaTimezone}` : ""}){p.geo ? ` · ${t("con ubicación")}${p.geo.accuracyMeters != null ? ` ±${p.geo.accuracyMeters} m` : ""}` : " · " + t("sin ubicación")}</li>)}</ul>
        </details>
        {item.self ? <p className={s.muted}>{t("Otro administrador debe revisar tus propias marcas.")}</p> : canEdit && <div className={s.form} style={{ marginTop: 8 }}>
          <TextField label={t("Motivo de la decisión")} labelHidden maxLength={1000} placeholder={t("Motivo (obligatorio)")}
            value={notes[item.id] ?? ""} onChange={value => setNotes(prev => ({ ...prev, [item.id]: value }))} />
          <div className={s.row}>
            <Button onClick={() => void decide(item, "RESOLVED")} disabled={pending === item.id}>{t("Marcar como atendido")}</Button>
            <Button variant="secondary" onClick={() => void decide(item, "DISMISSED")} disabled={pending === item.id}>{t("Descartar con motivo")}</Button>
          </div>
        </div>}
      </div>
    </li>)}</ul>
    {cursor && <Button variant="secondary" onClick={() => void load(cursor)} disabled={loading}>{t("Ver más envíos")}</Button>}
  </section>;
}
