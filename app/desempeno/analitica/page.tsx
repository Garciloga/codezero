import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { localeContext } from "../../../lib/localization/server";
import { performanceText } from "../../../lib/perf/i18n";
import { perfContext } from "../../../lib/perf/context";
import { label } from "../../../lib/perf/competencies";
import { REVIEW_MODES, STATE_LABEL } from "../../../lib/perf/modes";
import { PrintButton } from "../_components/PrintButton";
import pr from "../print.module.css";
import s from "../desempeno.module.css";

type A = { cycle_id: string; cycle_name: string; starts_on: string; group_key: string; group_label: string; competency_key: string;
  evaluated: number; avg_level: number | string; avg_gap: number | string | null; below_required: number; low: number; mid: number; high: number };
type P = { cycle_id: string; cycle_name: string; review_mode: string; state: string; starts_on: string; participants: number; assigned: number; submitted: number; external_submitted: number };
const GROUPS = ["organization", "department", "team", "position"] as const;
const GROUP_LABEL: Record<string, string> = { organization: "Organización", department: "Departamento", team: "Equipo", position: "Puesto" };
const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Analítica histórica: tablero ejecutivo (owner/admin) o de líder (su estructura). Solo ciclos cerrados y grupos con 5+ evaluados. */
export default async function Analytics({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const { locale } = await localeContext();
  const t = (v: string) => performanceText(locale, v);
  const q = await searchParams;
  const ctx = await perfContext(q.empresa);
  if (!ctx) redirect("/login");
  const org = ctx.current.organization_id;
  const vista = ctx.isAdmin && q.vista !== "lider" ? "ejecutiva" : "lider";
  if (vista === "lider") {
    const { count } = await ctx.supabase.from("organization_memberships").select("user_id", { count: "exact", head: true })
      .eq("organization_id", org).eq("reports_to", ctx.user.id).eq("active", true);
    if (!count && !ctx.isAdmin) notFound();
  }
  const group = GROUPS.includes(q.agrupar as never) ? q.agrupar! : vista === "ejecutiva" ? "department" : "organization";
  const from = q.desde && DATE.test(q.desde) ? q.desde : null;
  const to = q.hasta && DATE.test(q.hasta) ? q.hasta : null;
  const mode = (REVIEW_MODES as readonly string[]).includes(q.modalidad ?? "") ? q.modalidad! : null;
  const [{ data, error }, part] = await Promise.all([
    ctx.supabase.rpc("perf_org_analytics", { p_org: org, p_group: group, p_from: from, p_to: to, p_mode: mode, p_scope_leader: vista === "lider" }),
    vista === "ejecutiva" ? ctx.supabase.rpc("perf_participation", { p_org: org }) : Promise.resolve({ data: [] as P[] }),
  ]);
  const rows = (data ?? []) as A[];
  const { data: needsData } = await ctx.supabase.rpc("perf_team_needs", { p_org: org });
  const needs = (needsData ?? []) as { competency_key: string; evaluated: number; avg_gap: number | string; critical_count: number; activities: { id: number; title: string }[] }[];
  const participation = (part.data ?? []) as P[];
  const cycles = [...new Map(rows.map(r => [r.cycle_id, r])).values()].sort((a, b) => a.starts_on.localeCompare(b.starts_on));
  const lastCycle = cycles.at(-1);
  const comps = [...new Set(rows.map(r => r.competency_key))];
  const groupsInLast = [...new Map(rows.filter(r => r.cycle_id === lastCycle?.cycle_id).map(r => [r.group_key, r.group_label])).entries()];
  const heat = (v: number) => `color-mix(in srgb, var(--accent) ${Math.round(Math.max(0, Math.min(1, (v - 1) / 4)) * 60)}%, transparent)`;
  // Tendencia por competencia (promedio ponderado por evaluados en cada ciclo)
  const trend = comps.map(k => ({ k, points: cycles.map(c => {
    const rs = rows.filter(r => r.cycle_id === c.cycle_id && r.competency_key === k);
    const n = rs.reduce((a, r) => a + r.evaluated, 0);
    return n ? rs.reduce((a, r) => a + Number(r.avg_level) * r.evaluated, 0) / n : null;
  }) }));
  const dist = rows.filter(r => r.cycle_id === lastCycle?.cycle_id).reduce((a, r) => ({ low: a.low + r.low, mid: a.mid + r.mid, high: a.high + r.high, below: a.below + r.below_required }), { low: 0, mid: 0, high: 0, below: 0 });
  const distTotal = dist.low + dist.mid + dist.high;
  const qs = new URLSearchParams(Object.entries({ empresa: org, vista, agrupar: group, desde: from ?? "", hasta: to ?? "", modalidad: mode ?? "" }).filter(([, v]) => v));
  const pct = (n: number) => distTotal ? `${Math.round((n / distTotal) * 100)}%` : "—";

  return <main className={`${s.page} ${pr.sheet}`}>
    <header className={s.hero}>
      <p className={s.eyebrow}>{t("Desempeño y carrera")}</p>
      <h1>{vista === "ejecutiva" ? t("Analítica ejecutiva de desempeño") : t("Analítica de mi equipo")}</h1>
      <p className={s.lead}>{t("Evolución por competencia en ciclos cerrados. Solo se muestran grupos con 5 o más personas evaluadas para proteger la confidencialidad.")}</p>
      <nav className={s.rowActions}>
        <Link className={s.link} href="/desempeno">{t("← Mis evaluaciones")}</Link>
        {ctx.isAdmin && <Link className={s.link} aria-current={vista === "ejecutiva" ? "page" : undefined} href={`/desempeno/analitica?empresa=${org}`}>{t("Vista ejecutiva")}</Link>}
        <Link className={s.link} aria-current={vista === "lider" ? "page" : undefined} href={`/desempeno/analitica?empresa=${org}&vista=lider`}>{t("Vista de líder")}</Link>
      </nav>
    </header>

    <form className={`${s.panel} ${pr.noPrint}`} method="get" aria-label={t("Filtros")}>
      <input type="hidden" name="empresa" value={org} /><input type="hidden" name="vista" value={vista} />
      <div className={s.rowActions}>
        <label>{t("Agrupar por")} <select name="agrupar" defaultValue={group}>{GROUPS.map(g => <option key={g} value={g}>{t(GROUP_LABEL[g])}</option>)}</select></label>
        <label>{t("Modalidad")} <select name="modalidad" defaultValue={mode ?? ""}><option value="">{t("Todas")}</option>{REVIEW_MODES.map(m => <option key={m} value={m}>{m}°</option>)}</select></label>
        <label>{t("Desde")} <input type="date" name="desde" defaultValue={from ?? ""} /></label>
        <label>{t("Hasta")} <input type="date" name="hasta" defaultValue={to ?? ""} /></label>
        <button className={s.link} type="submit">{t("Aplicar")}</button>
      </div>
    </form>

    {error ? <p role="alert" className={s.bad}>{t("No tienes acceso a esta analítica.")}</p> : !rows.length ?
      <section className={s.panel}><p className={s.empty}>{t("Aún no hay ciclos cerrados con grupos de 5 o más personas evaluadas para estos filtros.")}</p></section> : <>
      <section className={s.kpis} aria-label={t("Indicadores")}>
        <div className={s.kpi}><strong>{cycles.length}</strong><span>{t("Ciclos cerrados")}</span></div>
        <div className={s.kpi}><strong>{comps.length}</strong><span>{t("Competencias")}</span></div>
        <div className={s.kpi}><strong>{pct(dist.high)}</strong><span>{t("Nivel alto (último ciclo)")}</span></div>
        <div className={s.kpi}><strong className={dist.low ? s.warn : undefined}>{pct(dist.low)}</strong><span>{t("Nivel bajo (último ciclo)")}</span></div>
        <div className={s.kpi}><strong>{dist.below}</strong><span>{t("Evaluaciones bajo lo requerido")}</span></div>
      </section>

      <section className={s.panel}>
        <h2>{t("Mapa de calor")} · {lastCycle?.cycle_name}</h2>
        <div className={s.tableWrap}><table className={s.table}>
          <thead><tr><th>{t("Competencia")}</th>{groupsInLast.map(([k, l]) => <th key={k}>{t(l)}</th>)}</tr></thead>
          <tbody>{comps.map(k => <tr key={k}><th scope="row">{label(k)}</th>{groupsInLast.map(([g]) => {
            const r = rows.find(x => x.cycle_id === lastCycle?.cycle_id && x.group_key === g && x.competency_key === k);
            return <td key={g}>{r ? <span className={s.heat} style={{ background: heat(Number(r.avg_level)) }} title={`n=${r.evaluated} · ${t("brecha")} ${r.avg_gap ?? "—"}`}>{Number(r.avg_level).toFixed(2)}</span> : "—"}</td>;
          })}</tr>)}</tbody>
        </table></div>
      </section>

      <section className={s.panel}>
        <h2>{t("Evolución por ciclo")}</h2>
        <div className={s.tableWrap}><table className={s.table}>
          <thead><tr><th>{t("Competencia")}</th>{cycles.map(c => <th key={c.cycle_id}>{c.cycle_name}</th>)}<th>{t("Cambio")}</th></tr></thead>
          <tbody>{trend.map(({ k, points }) => {
            const known = points.filter((p): p is number => p != null);
            const delta = known.length > 1 ? known.at(-1)! - known[0] : null;
            return <tr key={k}><th scope="row">{label(k)}</th>{points.map((p, i) => <td key={i}>{p == null ? "—" : p.toFixed(2)}</td>)}
              <td className={delta == null ? undefined : delta >= 0 ? s.ok : s.bad}>{delta == null ? "—" : `${delta >= 0 ? "+" : ""}${delta.toFixed(2)}`}</td></tr>;
          })}</tbody>
        </table></div>
      </section>
    </>}

    {needs.length > 0 && <section className={s.panel}>
      <h2>{t("Necesidades de formación del último ciclo")}</h2>
      <div className={s.tableWrap}><table className={s.table}>
        <thead><tr><th>{t("Competencia")}</th><th>{t("Evaluados")}</th><th>{t("Brecha promedio")}</th><th>{t("Brechas críticas")}</th><th>{t("Actividades sugeridas de Academia")}</th></tr></thead>
        <tbody>{needs.map(n => <tr key={n.competency_key}><th scope="row">{label(n.competency_key)}</th><td>{n.evaluated}</td><td>{Number(n.avg_gap).toFixed(2)}</td><td>{n.critical_count}</td>
          <td>{n.activities.length ? n.activities.map(a => a.title).join(" · ") : t("Sin actividades en el catálogo")}</td></tr>)}</tbody>
      </table></div>
    </section>}

    {vista === "ejecutiva" && participation.length > 0 && <section className={s.panel}>
      <h2>{t("Participación por ciclo")}</h2>
      <div className={s.tableWrap}><table className={s.table}>
        <thead><tr><th>{t("Ciclo")}</th><th>{t("Modalidad")}</th><th>{t("Estado")}</th><th>{t("Participantes")}</th><th>{t("Evaluaciones asignadas")}</th><th>{t("Enviadas")}</th><th>{t("Externas")}</th><th>{t("Tasa de respuesta")}</th></tr></thead>
        <tbody>{participation.map(p => <tr key={p.cycle_id}>
          <td><Link className={s.link} href={`/desempeno/360/${p.cycle_id}`}>{p.cycle_name}</Link></td><td>{p.review_mode}°</td><td>{t(STATE_LABEL[p.state as keyof typeof STATE_LABEL] ?? p.state)}</td>
          <td>{p.participants}</td><td>{p.assigned}</td><td>{p.submitted}</td><td>{p.external_submitted}</td>
          <td>{p.assigned ? `${Math.round((p.submitted / p.assigned) * 100)}%` : "—"}</td></tr>)}</tbody>
      </table></div>
    </section>}

    {rows.length > 0 && <section className={`${s.panel} ${pr.noPrint}`} aria-label={t("Exportar")}>
      <div className={s.rowActions}>
        <a className={s.link} href={`/desempeno/analitica/exportar?${qs}&formato=csv`}>{t("Descargar CSV")}</a>
        <a className={s.link} href={`/desempeno/analitica/exportar?${qs}&formato=xls`}>{t("Descargar Excel")}</a>
        <PrintButton label={t("Exportar PDF")} />
      </div>
    </section>}
  </main>;
}
