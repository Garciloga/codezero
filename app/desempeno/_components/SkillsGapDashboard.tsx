import Link from "next/link";
import { label } from "../../../lib/perf/competencies";
import type { GapRow } from "../../../lib/perf/types";

/** Radar SVG sin dependencias (server component) + barras comparativas. */
export function SkillsGapDashboard({ rows, planHref }: { rows: GapRow[]; planHref?: string }) {
  if (rows.length === 0)
    return (
      <div className="rounded-xl border border-dashed border-slate-300 p-10 text-center text-slate-500">
        Aún no hay evaluaciones enviadas en este ciclo.
      </div>
    );

  const scored = rows.filter((r) => r.current_level != null);
  const avgGap = scored.length ? scored.reduce((a, r) => a + Math.max(0, r.gap ?? 0), 0) / scored.length : 0;
  const met = scored.filter((r) => (r.gap ?? 0) <= 0).length;
  const critical = rows.filter((r) => (r.gap ?? 0) >= 1);

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-3">
        <Stat title="Competencias en nivel" value={`${met}/${scored.length}`} />
        <Stat title="Brecha promedio" value={avgGap.toFixed(2)} tone={avgGap >= 1 ? "bad" : avgGap > 0 ? "warn" : "good"} />
        <Stat title="Brechas críticas (≥ 1)" value={String(critical.length)} tone={critical.length ? "bad" : "good"} />
      </div>

      <div className="grid gap-6 lg:grid-cols-5">
        <section className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-2">
          <h2 className="mb-2 font-medium text-slate-900">Perfil vs. puesto</h2>
          <Radar rows={rows} />
          <div className="mt-3 flex justify-center gap-5 text-xs text-slate-600">
            <Legend className="bg-slate-400" text="Requerido" dashed />
            <Legend className="bg-indigo-600" text="Actual" />
          </div>
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-3">
          <h2 className="mb-4 font-medium text-slate-900">Detalle por competencia</h2>
          <ul className="space-y-4">
            {rows.map((r) => (
              <li key={r.competency_key}>
                <div className="mb-1 flex items-baseline justify-between text-sm">
                  <span className="font-medium text-slate-800">
                    {label(r.competency_key)}
                    {r.weight === "high" && <span className="ml-2 text-xs text-amber-600">● crítica</span>}
                  </span>
                  <GapBadge gap={r.gap} />
                </div>
                <div className="relative h-3 rounded-full bg-slate-100">
                  <div
                    className={`absolute inset-y-0 left-0 rounded-full ${barTone(r.gap)}`}
                    style={{ width: `${((r.current_level ?? 0) / 5) * 100}%` }}
                  />
                  <div
                    className="absolute -top-1 h-5 w-0.5 bg-slate-800"
                    style={{ left: `calc(${(r.required_level / 5) * 100}% - 1px)` }}
                    title={`Requerido: ${r.required_level}`}
                  />
                </div>
                <p className="mt-1 text-xs text-slate-500">
                  Actual {fmt(r.current_level)} · Requerido {r.required_level} · Auto {fmt(r.self_score)} · Líder {fmt(r.manager_score)} · 360°{" "}
                  {r.peer_score != null ? `${fmt(r.peer_score)} (${r.peer_count})` : r.peer_count ? `— (${r.peer_count}, mín. 2)` : "—"}
                </p>
              </li>
            ))}
          </ul>
        </section>
      </div>

      {critical.length > 0 && planHref && (
        <div className="flex items-center justify-between rounded-xl bg-indigo-50 p-5">
          <p className="text-sm text-indigo-900">
            Prioriza: <strong>{critical.slice(0, 3).map((r) => label(r.competency_key)).join(", ")}</strong>
          </p>
          <Link href={planHref} className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700">
            Crear plan de desarrollo
          </Link>
        </div>
      )}
    </div>
  );
}

function Radar({ rows }: { rows: GapRow[] }) {
  const size = 320, c = size / 2, R = 115, n = rows.length;
  const pt = (i: number, v: number) => {
    const a = (Math.PI * 2 * i) / n - Math.PI / 2;
    return [c + Math.cos(a) * (R * v) / 5, c + Math.sin(a) * (R * v) / 5] as const;
  };
  const poly = (vals: number[]) => vals.map((v, i) => pt(i, v).join(",")).join(" ");

  return (
    <svg viewBox={`0 0 ${size} ${size}`} className="mx-auto w-full max-w-sm" role="img" aria-label="Radar de competencias">
      {[1, 2, 3, 4, 5].map((l) => (
        <polygon key={l} points={poly(Array(n).fill(l))} fill="none" stroke="#e2e8f0" />
      ))}
      {rows.map((_, i) => {
        const [x, y] = pt(i, 5);
        return <line key={i} x1={c} y1={c} x2={x} y2={y} stroke="#e2e8f0" />;
      })}
      <polygon points={poly(rows.map((r) => r.required_level))} fill="rgba(100,116,139,.08)" stroke="#64748b" strokeDasharray="4 3" strokeWidth={1.5} />
      <polygon points={poly(rows.map((r) => r.current_level ?? 0))} fill="rgba(79,70,229,.18)" stroke="#4f46e5" strokeWidth={2} />
      {rows.map((r, i) => {
        const [x, y] = pt(i, 6.1);
        return (
          <text key={r.competency_key} x={x} y={y} fontSize={10} textAnchor={x < c - 5 ? "end" : x > c + 5 ? "start" : "middle"} dominantBaseline="middle" fill="#334155">
            {label(r.competency_key)}
          </text>
        );
      })}
    </svg>
  );
}

const fmt = (v: number | null) => (v == null ? "—" : v.toFixed(1));
const barTone = (g: number | null) => (g == null ? "bg-slate-300" : g <= 0 ? "bg-emerald-500" : g < 1 ? "bg-amber-400" : "bg-rose-500");

function GapBadge({ gap }: { gap: number | null }) {
  if (gap == null) return <span className="text-xs text-slate-400">Sin datos</span>;
  if (gap <= 0) return <span className="text-xs font-medium text-emerald-600">✓ Cumple {gap < 0 ? `(+${Math.abs(gap).toFixed(1)})` : ""}</span>;
  return <span className={`text-xs font-medium ${gap >= 1 ? "text-rose-600" : "text-amber-600"}`}>Brecha {gap.toFixed(1)}</span>;
}

function Stat({ title, value, tone = "neutral" }: { title: string; value: string; tone?: "good" | "warn" | "bad" | "neutral" }) {
  const t = { good: "text-emerald-600", warn: "text-amber-600", bad: "text-rose-600", neutral: "text-slate-900" }[tone];
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5">
      <p className="text-sm text-slate-500">{title}</p>
      <p className={`mt-1 text-2xl font-semibold tabular-nums ${t}`}>{value}</p>
    </div>
  );
}

function Legend({ className, text, dashed }: { className: string; text: string; dashed?: boolean }) {
  return (
    <span className="flex items-center gap-1.5">
      <span className={`h-0.5 w-4 ${className} ${dashed ? "opacity-70" : ""}`} />
      {text}
    </span>
  );
}
