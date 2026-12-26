"use client";
import LocalizedClient from "./localization/client";
import { useState } from "react";
import { reviewSchedule, type ReviewEvent } from "../../lib/spaced-review";
import { Button } from "../ui";

type Props = { events: readonly ReviewEvent[]; titles: Record<string, string>; onOpenSample: () => void };

/** AC-03: calendario explicado a partir de fechas reales. Marcar un repaso no cambia calificaciones. */
export default function SpacedReview({ events: initial, titles, onOpenSample }: Props) {
  const [events, setEvents] = useState<ReviewEvent[]>([...initial]);
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const items = reviewSchedule(events, new Date().toISOString());
  const due = items.filter(i => i.status === "due"), upcoming = items.filter(i => i.status === "upcoming").slice(0, 5);
  async function markReviewed(sample: string) {
    if (busy) return;
    setBusy(sample); setMessage("");
    try {
      const response = await fetch("/api/practice-review", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ sample, outcome: "reviewed", requestId: crypto.randomUUID() }) });
      const result = await response.json();
      if (!response.ok || typeof result.occurredAt !== "string") throw new Error(result.error || "No se pudo guardar el repaso");
      setEvents(current => [...current, { sample, outcome: "reviewed", occurredAt: result.occurredAt }]);
      setMessage("Repaso registrado.");
    } catch (error) { setMessage(error instanceof Error ? error.message : "No se pudo guardar el repaso"); }
    finally { setBusy(null); }
  }
  return <LocalizedClient><section className="card" aria-labelledby="spaced-review-heading" style={{ marginTop: 24 }}>
    <h2 id="spaced-review-heading">Repaso programado</h2>
    <p>Calculado con las fechas en que superaste o repasaste cada muestra: 1, 3, 7 y 14 días. Repasar antes de la fecha no adelanta la etapa. Es una guía de estudio; no califica ni acredita competencias.</p>
    {!items.length && <p>Cuando superes una muestra aparecerá aquí su primer repaso.</p>}
    {due.length > 0 && <><h3>Para hoy</h3><ul>{due.map(i => <li key={i.sample}>
      <a href={"#sample-" + i.sample} onClick={onOpenSample}>{titles[i.sample] ?? i.sample}</a>
      <p className="muted">{i.reason} Tocaba el {i.dueDay}.</p>
      <Button variant="secondary" disabled={busy !== null} onClick={() => markReviewed(i.sample)}>{busy === i.sample ? "Guardando…" : "Marcar como repasado"}</Button>
    </li>)}</ul></>}
    {items.length > 0 && !due.length && <p>No tienes repasos pendientes hoy.</p>}
    {upcoming.length > 0 && <><h3>Próximos</h3><ul>{upcoming.map(i => <li key={i.sample}>{titles[i.sample] ?? i.sample} · {i.dueDay}<p className="muted">{i.reason}</p></li>)}</ul></>}
    <p role="status" aria-live="polite">{message}</p>
  </section></LocalizedClient>;
}
