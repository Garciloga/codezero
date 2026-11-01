/** F2.4 Process Intelligence: deterministic metrics. */
export type MetricPoint = { metric: string; value: number; period_start: string };
export function beforeAfter(points: MetricPoint[], metric: string, pivot: string, lowerIsBetter = true) {
 const p = points.filter(x => x.metric === metric);
 const avg = (a: MetricPoint[]) => a.length ? Math.round(a.reduce((s, x) => s + x.value, 0) / a.length * 100) / 100 : null;
 const before = avg(p.filter(x => x.period_start < pivot)), after = avg(p.filter(x => x.period_start >= pivot));
 const change = before === null || after === null || before === 0 ? null : Math.round((after - before) / Math.abs(before) * 1000) / 10;
 const improved = change === null ? null : lowerIsBetter ? change < 0 : change > 0;
 return {metric, before, after, changePct: change, improved, samplesBefore: p.filter(x => x.period_start < pivot).length, samplesAfter: p.filter(x => x.period_start >= pivot).length};
}
/** Bottleneck: stage whose average cycle time exceeds the process mean by factor. */
export function bottlenecks(stages: {stage: string; cycle_minutes: number}[], factor = 1.5) {
 const m = new Map<string, number[]>(); stages.forEach(s => m.set(s.stage, [...(m.get(s.stage) ?? []), s.cycle_minutes]));
 const avgs = [...m].map(([stage, v]) => ({stage, average: v.reduce((a, b) => a + b, 0) / v.length, samples: v.length}));
 if (!avgs.length) return [];
 const mean = avgs.reduce((a, b) => a + b.average, 0) / avgs.length;
 return avgs.filter(a => a.average > mean * factor).sort((a, b) => b.average - a.average).map(a => ({...a, average: Math.round(a.average * 10) / 10, ratio: Math.round(a.average / mean * 100) / 100}));
}
/** Repetitive incidents: same normalized category recurring >= min times. */
export function repetitive(incidents: {category: string}[], min = 3) {
 const m = new Map<string, number>(); incidents.forEach(i => { const k = i.category.trim().toLowerCase(); m.set(k, (m.get(k) ?? 0) + 1); });
 return [...m].filter(([, n]) => n >= min).map(([category, count]) => ({category, count})).sort((a, b) => b.count - a.count);
}
/** Validates an import (CSV text: metric,value,period_start[,stage]). Rejects whole file on any invalid row. */
export function parseMetricImport(csv: string, maxRows = 2000) {
 const lines = csv.replace(/\r/g, '').split('\n').filter(l => l.trim());
 if (!lines.length) throw Error('IMPORT_EMPTY');
 const header = lines[0].split(',').map(s => s.trim().toLowerCase());
 if (header.join(',') !== 'metric,value,period_start') throw Error('IMPORT_HEADER');
 if (lines.length - 1 > maxRows) throw Error('IMPORT_TOO_LARGE');
 return lines.slice(1).map((l, i) => {
  const [metric, value, period] = l.split(',').map(s => s.trim());
  const v = Number(value);
  if (!/^[a-z0-9_]{2,60}$/.test(metric) || !Number.isFinite(v) || !/^\d{4}-\d{2}-\d{2}$/.test(period) || Number.isNaN(Date.parse(period))) throw Error('IMPORT_ROW_' + (i + 2));
  return {metric, value: v, period_start: period};
 });
}
