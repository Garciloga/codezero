import { localeContext } from "../../../lib/localization/server";
import { performanceText } from "../../../lib/perf/i18n";
import Link from "next/link";
import { label } from "../../../lib/perf/competencies";
import type { GapRow } from "../../../lib/perf/types";
import s from "../desempeno.module.css";

const cx = (...c: (string | false | undefined)[]) => c.filter(Boolean).join(" ");

/** Radar SVG sin dependencias (server component) + barras comparativas. */
export async function SkillsGapDashboard({ rows, planHref }: { rows: GapRow[]; planHref?: string }) {
  const {locale}=await localeContext();
  const t=(value:string)=>performanceText(locale,value);
  if (rows.length === 0) return <div className={s.empty}>{t("Aún no hay evaluaciones enviadas en este ciclo.")}</div>;

  const scored = rows.filter((r) => r.current_level != null);
  const avgGap = scored.length ? scored.reduce((a, r) => a + Math.max(0, r.gap ?? 0), 0) / scored.length : 0;
  const met = scored.filter((r) => (r.gap ?? 0) <= 0).length;
  const critical = rows.filter((r) => (r.gap ?? 0) >= 1);

  return (
    <>
      <div className={s.grid3}>
        <Stat title={t("Competencias en nivel")} value={`${met}/${scored.length}`} />
        <Stat title={t("Brecha promedio")} value={avgGap.toFixed(2)} tone={avgGap >= 1 ? s.bad : avgGap > 0 ? s.warn : s.good} />
        <Stat title={t("Brechas críticas (≥ 1)")} value={String(critical.length)} tone={critical.length ? s.bad : s.good} />
      </div>

      <div className={s.split}>
        <section className={s.panel}>
          <h2>{t("Perfil vs. puesto")}</h2>
          <Radar rows={rows} t={t} />
          <div className={s.legend}>
            <span><i className={s.swatchReq} />{t("Requerido")}</span>
            <span><i className={s.swatch} />{t("Actual")}</span>
          </div>
        </section>

        <section className={s.panel}>
          <h2>{t("Detalle por competencia")}</h2>
          <ul className={s.bars}>
            {rows.map((r) => (
              <li key={r.competency_key}>
                <div className={s.barHead}>
                  <strong>
                    {t(label(r.competency_key))}
                    {r.weight === "high" && <span className={s.compChip}>● {t("crítica")}</span>}
                  </strong>
                  <GapBadge gap={r.gap} t={t} />
                </div>
                <div className={s.track}>
                  <div className={cx(s.barFill, barTone(r.gap))} style={{ width: `${((r.current_level ?? 0) / 5) * 100}%` }} />
                  <div className={s.marker} style={{ left: `calc(${(r.required_level / 5) * 100}% - 1px)` }} title={`${t("Requerido:")} ${r.required_level}`} />
                </div>
                <p className={s.detail}>
                  Actual {fmt(r.current_level)} · Requerido {r.required_level} · Auto {fmt(r.self_score)} · Líder {fmt(r.manager_score)} · 360°{" "}
                  {r.peer_score != null ? `${fmt(r.peer_score)} (${r.peer_count})` : r.peer_count ? `— (${r.peer_count}, mín. 2)` : "—"}
                </p>
              </li>
            ))}
          </ul>
        </section>
      </div>

      {critical.length > 0 && planHref && (
        <div className={s.callout}>
          <p>{t("Prioriza:")} <strong>{critical.slice(0, 3).map((r) => t(label(r.competency_key))).join(", ")}</strong></p>
          <Link href={planHref} className={s.btn}>{t("Crear plan de desarrollo")}</Link>
        </div>
      )}
    </>
  );
}

function Radar({ rows, t }: { rows: GapRow[]; t:(text:string)=>string }) {
  const size = 340, c = size / 2, R = 118, n = rows.length;
  const pt = (i: number, v: number) => {
    const a = (Math.PI * 2 * i) / n - Math.PI / 2;
    return [c + (Math.cos(a) * R * v) / 5, c + (Math.sin(a) * R * v) / 5] as const;
  };
  const poly = (vals: number[]) => vals.map((v, i) => pt(i, v).join(",")).join(" ");
  return (
    <svg viewBox={`0 0 ${size} ${size}`} className={s.radar} role="img" aria-label={t("Radar de competencias: requerido vs. actual")}>
      {[1, 2, 3, 4, 5].map((l) => <polygon key={l} className={s.grid} points={poly(Array(n).fill(l))} />)}
      {rows.map((_, i) => {
        const [x, y] = pt(i, 5);
        return <line key={i} className={s.grid} x1={c} y1={c} x2={x} y2={y} />;
      })}
      <polygon className={s.req} points={poly(rows.map((r) => r.required_level))} />
      <polygon className={s.cur} points={poly(rows.map((r) => r.current_level ?? 0))} />
      {rows.map((r, i) => {
        const [x, y] = pt(i, 6.1);
        return (
          <text key={r.competency_key} x={x} y={y} textAnchor={x < c - 5 ? "end" : x > c + 5 ? "start" : "middle"} dominantBaseline="middle">
            {t(label(r.competency_key))}
          </text>
        );
      })}
    </svg>
  );
}

const fmt = (v: number | null) => (v == null ? "—" : v.toFixed(1));
const barTone = (g: number | null) => (g == null ? s.barNone : g <= 0 ? s.barGood : g < 1 ? s.barWarn : s.barBad);

function GapBadge({ gap, t }: { gap: number | null; t:(text:string)=>string }) {
  if (gap == null) return <span className={cx(s.badge, s.muted)}>{t("Sin datos")}</span>;
  if (gap <= 0) return <span className={cx(s.badge, s.good)}>✓ {t("Cumple")}{gap < 0 ? ` (+${Math.abs(gap).toFixed(1)})` : ""}</span>;
  return <span className={cx(s.badge, gap >= 1 ? s.bad : s.warn)}>{t("Brecha")} {gap.toFixed(1)}</span>;
}

function Stat({ title, value, tone }: { title: string; value: string; tone?: string }) {
  return (
    <div className={cx(s.panel, s.stat)}>
      <span className={s.muted}>{title}</span>
      <strong className={tone}>{value}</strong>
    </div>
  );
}
