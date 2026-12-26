/**
 * Emerald Premium 2.0 · chart primitives.
 * Pure SVG, server- and client-safe, no dependencies. Every chart receives
 * real, already-authorised values: null/NaN/negative inputs are treated as
 * missing and are never drawn as zero. When nothing is valid the caller gets a
 * designed empty state instead of an invented series.
 */
import LocalizedClient from "../localization/client";
import type {ReactNode} from "react";
import "./emerald.css";

export type Datum = {label: string; value: number | null};
const valid = (v: number | null | undefined): v is number => typeof v === "number" && Number.isFinite(v) && v >= 0;

export function ChartEmpty({children}: {children?: ReactNode}) {
  return <LocalizedClient><p className="ep2-chart-empty" data-empty="true">{children ?? "Sin datos suficientes para dibujar esta gráfica."}</p></LocalizedClient>;
}

/** Donut with centred metric. Segments must be non-negative. */
export function Donut({segments, label, value, caption, size = 168}: {
  segments: {label: string; value: number; tone?: "primary" | "secondary" | "muted" | "warning"}[];
  label: string; value: ReactNode; caption?: string; size?: number;
}) {
  const clean = segments.filter(s => valid(s.value));
  const total = clean.reduce((sum, s) => sum + s.value, 0);
  const r = 42, c = 2 * Math.PI * r;
  let offset = 0;
  return <LocalizedClient><figure className="ep2-donut" style={{width: size, height: size}}>
    <svg viewBox="0 0 100 100" role="img" aria-label={label}>
      <title>{label + ": " + clean.map(s => s.label + " " + s.value).join(", ")}</title>
      <circle cx="50" cy="50" r={r} className="ep2-donut-track"/>
      {total > 0 && clean.map((s, i) => {
        const len = (s.value / total) * c;
        const el = <circle key={s.label + i} cx="50" cy="50" r={r} className="ep2-donut-seg" data-tone={s.tone ?? (i === 0 ? "primary" : i === 1 ? "secondary" : "muted")}
          strokeDasharray={`${Math.max(0, len - (clean.length > 1 ? 1.5 : 0))} ${c}`} strokeDashoffset={-offset} transform="rotate(-90 50 50)"/>;
        offset += len;
        return el;
      })}
    </svg>
    <figcaption><strong className="ep2-metric">{value}</strong>{caption && <span>{caption}</span>}</figcaption>
  </figure></LocalizedClient>;
}

/** Smooth area/line chart with gradient fill and highlighted last point. */
export function AreaChart({points, label, unit = "", min, max, height = 160, id}: {
  points: Datum[]; label: string; unit?: string; min?: number; max?: number; height?: number; id: string;
}) {
  const ok = points.filter(p => valid(p.value)) as {label: string; value: number}[];
  if (ok.length < 2) return <LocalizedClient><ChartEmpty/></LocalizedClient>;
  const W = 600, H = height, pad = 28;
  const lo = min ?? Math.min(...ok.map(p => p.value)), hi = max ?? Math.max(...ok.map(p => p.value));
  const span = hi - lo || 1;
  const xy = points.map((p, i) => valid(p.value) ? [pad + (i * (W - pad * 2)) / Math.max(1, points.length - 1), H - pad - ((p.value - lo) / span) * (H - pad * 2)] as const : null);
  const pts = xy.filter(Boolean) as (readonly [number, number])[];
  const line = pts.map(([x, y], i) => {
    if (i === 0) return `M${x},${y}`;
    const [px, py] = pts[i - 1]; const cx = (px + x) / 2;
    return `C${cx},${py} ${cx},${y} ${x},${y}`;
  }).join(" ");
  const area = `${line} L${pts.at(-1)![0]},${H - pad} L${pts[0][0]},${H - pad} Z`;
  const last = pts.at(-1)!;
  return <LocalizedClient><svg className="ep2-area" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label} preserveAspectRatio="none">
    <title>{label + ". " + ok.map(p => p.label + ": " + p.value + unit).join("; ")}</title>
    <defs><linearGradient id={"ep2a-" + id} x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stopColor="currentColor" stopOpacity=".32"/><stop offset="100%" stopColor="currentColor" stopOpacity="0"/></linearGradient></defs>
    {[0, .25, .5, .75, 1].map(t => <line key={t} x1={pad} x2={W - pad} y1={pad + t * (H - pad * 2)} y2={pad + t * (H - pad * 2)} className="ep2-grid"/>)}
    <path d={area} fill={`url(#ep2a-${id})`}/>
    <path d={line} className="ep2-line" fill="none" vectorEffect="non-scaling-stroke"/>
    {pts.map(([x, y], i) => <circle key={i} cx={x} cy={y} r={i === pts.length - 1 ? 5 : 3} className={i === pts.length - 1 ? "ep2-dot ep2-dot-last" : "ep2-dot"} vectorEffect="non-scaling-stroke"/>)}
    <circle cx={last[0]} cy={last[1]} r="10" className="ep2-halo"/>
  </svg></LocalizedClient>;
}

/** Rounded vertical bars; the highlighted (default: last) bar glows. */
export function BarChart({points, label, unit = "", highlight, max}: {
  points: Datum[]; label: string; unit?: string; highlight?: number; max?: number;
}) {
  const ok = points.filter(p => valid(p.value));
  if (!ok.length) return <LocalizedClient><ChartEmpty/></LocalizedClient>;
  const top = max ?? Math.max(...ok.map(p => p.value as number), 1);
  const hi = highlight ?? points.length - 1;
  return <LocalizedClient><div className="ep2-bars" role="img" aria-label={label + ". " + ok.map(p => p.label + ": " + p.value + unit).join("; ")}>
    {points.map((p, i) => <div key={p.label + i} className="ep2-bar" data-active={i === hi || undefined}>
      <span className="ep2-bar-value">{valid(p.value) ? p.value + unit : "—"}</span>
      <span className="ep2-bar-track"><i style={{height: valid(p.value) ? Math.max(4, (p.value / top) * 100) + "%" : 0}}/></span>
      <span className="ep2-bar-label">{p.label}</span>
    </div>)}
  </div></LocalizedClient>;
}

/** Horizontal progress list (competencies, quotas, etc.). */
export function ProgressList({items, unit = "%", max = 100}: {items: Datum[]; unit?: string; max?: number}) {
  return <LocalizedClient><ul className="ep2-progress-list">
    {items.map((it, i) => <li key={it.label + i}>
      <span className="ep2-progress-head"><span>{it.label}</span><b className="ep2-metric">{valid(it.value) ? Math.round(it.value) + unit : "Sin dato"}</b></span>
      <span className="ep2-progress-track"><i style={{width: valid(it.value) ? Math.min(100, (it.value / max) * 100) + "%" : 0}}/></span>
    </li>)}
  </ul></LocalizedClient>;
}

/** Heatmap (rows × columns). Intensity 0..1; null cells render as "sin dato". */
export function Heatmap({rows, columns, values, label}: {rows: string[]; columns: string[]; values: (number | null)[][]; label: string}) {
  return <LocalizedClient><div className="ep2-heatmap" role="img" aria-label={label} style={{gridTemplateColumns: `auto repeat(${columns.length}, minmax(10px, 1fr))`}}>
    {rows.map((row, r) => <div key={row} className="ep2-heat-row" style={{display: "contents"}}>
      <span className="ep2-heat-label">{row}</span>
      {columns.map((col, c) => {
        const v = values[r]?.[c];
        const level = !valid(v) ? "none" : v >= .66 ? "high" : v >= .33 ? "mid" : "low";
        return <span key={col} className="ep2-heat-cell" data-level={level} title={`${row} · ${col}: ${valid(v) ? Math.round(v * 100) + "%" : "sin dato"}`}/>;
      })}
    </div>)}
  </div></LocalizedClient>;
}

/** Tiny inline sparkline for KPI tiles. */
export function Sparkline({values, label}: {values: (number | null)[]; label: string}) {
  const ok = values.filter(valid);
  if (ok.length < 2) return null;
  const lo = Math.min(...ok), hi = Math.max(...ok), span = hi - lo || 1;
  const d = values.map((v, i) => valid(v) ? `${i === 0 ? "M" : "L"}${(i / (values.length - 1)) * 100},${28 - ((v - lo) / span) * 24}` : "").join(" ");
  return <LocalizedClient><svg className="ep2-spark" viewBox="0 0 100 30" role="img" aria-label={label} preserveAspectRatio="none"><path d={d} fill="none" vectorEffect="non-scaling-stroke"/></svg></LocalizedClient>;
}

/** Growth indicator: ▲ +1.8 pp / ▼ −2 %. */
export function Delta({value, suffix = "%", label}: {value: number | null; suffix?: string; label?: string}) {
  if (!valid(Math.abs(value ?? NaN))) return null;
  const v = value as number;
  return <LocalizedClient><span className="ep2-delta" data-trend={v > 0 ? "up" : v < 0 ? "down" : "flat"}>
    {v > 0 ? "↑" : v < 0 ? "↓" : "→"} {v > 0 ? "+" : ""}{v}{suffix}{label && <small>{label}</small>}
  </span></LocalizedClient>;
}
