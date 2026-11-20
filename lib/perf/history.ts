// Turns perf_360_history rows into per-competency trends across closed 360 cycles (oldest -> newest).
export type HistoryRow = { cycle_id: string; cycle_name: string; ends_on: string; competency_key: string; current_level: number | string | null };
export type Trend = { competency: string; points: { cycle: string; endsOn: string; level: number | null }[]; change: number | null };

export function historyTrends(rows: readonly HistoryRow[]): { cycles: { id: string; name: string; endsOn: string }[]; trends: Trend[] } {
  const cycles = [...new Map(rows.map(r => [r.cycle_id, { id: r.cycle_id, name: r.cycle_name, endsOn: r.ends_on }])).values()]
    .sort((a, b) => a.endsOn.localeCompare(b.endsOn));
  const byComp = new Map<string, Map<string, number | null>>();
  for (const r of rows) {
    const v = r.current_level == null ? null : Number(r.current_level);
    if (!byComp.has(r.competency_key)) byComp.set(r.competency_key, new Map());
    byComp.get(r.competency_key)!.set(r.cycle_id, Number.isFinite(v) ? v : null);
  }
  const trends = [...byComp.entries()].map(([competency, m]) => {
    const points = cycles.map(c => ({ cycle: c.name, endsOn: c.endsOn, level: m.has(c.id) ? m.get(c.id)! : null }));
    const known = points.filter(p => p.level != null) as { level: number }[];
    const change = known.length >= 2 ? Math.round((known[known.length - 1].level - known[known.length - 2].level) * 100) / 100 : null;
    return { competency, points, change };
  }).sort((a, b) => a.competency.localeCompare(b.competency));
  return { cycles, trends };
}
