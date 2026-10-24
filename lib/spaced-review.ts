/**
 * Bloque 2 · AC-03 · Repetición espaciada explicada, derivada SOLO de eventos fechados (AC-02).
 * Intervalos 1/3/7/14 días. Un repaso cuenta solo si ocurre en o después de su fecha; repasar
 * antes no adelanta la etapa. Tras la última etapa se mantiene un repaso cada 14 días.
 * Orientación de estudio: no califica, no acredita competencias y no se comparte con empresas.
 */
export const REVIEW_INTERVALS = [1, 3, 7, 14] as const;
export const REVIEW_TIME_ZONE = "America/Mexico_City";

export type ReviewEvent = { sample: string; outcome: "passed" | "reviewed"; occurredAt: string };
export type ReviewItem = { sample: string; stage: number; lastDay: string; dueDay: string; status: "due" | "upcoming"; intervalDays: number; reason: string };

export function localDay(iso: string, timeZone: string = REVIEW_TIME_ZONE): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(iso));
}
function addDays(day: string, days: number): string {
  const d = new Date(day + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() + days); return d.toISOString().slice(0, 10);
}

export function reviewSchedule(events: readonly ReviewEvent[], nowIso: string, timeZone: string = REVIEW_TIME_ZONE): ReviewItem[] {
  const today = localDay(nowIso, timeZone);
  const bySample = new Map<string, ReviewEvent[]>();
  for (const e of events) {
    if (!e || typeof e.sample !== "string" || Number.isNaN(Date.parse(e.occurredAt))) continue;
    bySample.set(e.sample, [...(bySample.get(e.sample) ?? []), e]);
  }
  const items: ReviewItem[] = [];
  for (const [sample, list] of bySample) {
    const sorted = [...list].sort((a, b) => a.occurredAt.localeCompare(b.occurredAt));
    const start = sorted.findIndex(e => e.outcome === "passed");
    if (start < 0) continue; // Sin una práctica superada no hay nada que repasar.
    let stage = 0, lastDay = localDay(sorted[start].occurredAt, timeZone);
    for (const e of sorted.slice(start + 1)) {
      const day = localDay(e.occurredAt, timeZone);
      const interval = REVIEW_INTERVALS[Math.min(stage, REVIEW_INTERVALS.length - 1)];
      if (day >= addDays(lastDay, interval)) { stage = Math.min(stage + 1, REVIEW_INTERVALS.length); lastDay = day; }
    }
    const intervalDays = REVIEW_INTERVALS[Math.min(stage, REVIEW_INTERVALS.length - 1)];
    const dueDay = addDays(lastDay, intervalDays);
    const reason = stage >= REVIEW_INTERVALS.length
      ? `Mantenimiento: repaso cada ${intervalDays} días desde el ${lastDay}.`
      : `Etapa ${stage + 1} de ${REVIEW_INTERVALS.length}: ${intervalDays} ${intervalDays === 1 ? "día" : "días"} después de tu última práctica válida (${lastDay}).`;
    items.push({ sample, stage, lastDay, dueDay, status: dueDay <= today ? "due" : "upcoming", intervalDays, reason });
  }
  return items.sort((a, b) => a.dueDay.localeCompare(b.dueDay) || a.sample.localeCompare(b.sample));
}
