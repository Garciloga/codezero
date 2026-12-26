import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { localeContext } from "../../../lib/localization/server";
import { performanceText } from "../../../lib/perf/i18n";
import { perfContext } from "../../../lib/perf/context";
import s from "../desempeno.module.css";

type Row = { plan_id: string; subject_id: string; display_name: string | null; objective: string; plan_type: string; state: string;
  due_on: string | null; progress: number | string; overdue: boolean; krs: number; last_checkin: string | null };
const STATE: Record<string, string> = { draft: "Borrador", pending_approval: "En aprobación", active: "Activo", at_risk: "En riesgo", completed: "Cumplido", cancelled: "Cancelado" };
const TYPE: Record<string, string> = { development: "Desarrollo", improvement: "Plan de mejora", career: "Plan de carrera", okr: "OKR" };

/** Seguimiento grupal de objetivos: el líder ve su estructura; owner/admin toda la organización (RPC perf_plans_overview). */
export default async function PlansOverview({ searchParams }: { searchParams: Promise<{ empresa?: string; estado?: string }> }) {
  const { locale } = await localeContext();
  const t = (v: string) => performanceText(locale, v);
  const { empresa, estado } = await searchParams;
  const ctx = await perfContext(empresa);
  if (!ctx) redirect("/login");
  const { data, error } = await ctx.supabase.rpc("perf_plans_overview", { p_org: ctx.current.organization_id });
  const all = (data ?? []) as Row[];
  if (!error && !all.length && !ctx.isAdmin) {
    const { count } = await ctx.supabase.from("organization_memberships").select("user_id", { count: "exact", head: true })
      .eq("organization_id", ctx.current.organization_id).eq("reports_to", ctx.user.id).eq("active", true);
    if (!count) notFound();
  }
  const rows = estado ? all.filter(r => estado === "vencidos" ? r.overdue : r.state === estado) : all;
  const kpi = {
    total: all.length, pending: all.filter(r => r.state === "pending_approval").length, risk: all.filter(r => r.state === "at_risk").length,
    overdue: all.filter(r => r.overdue).length, done: all.filter(r => r.state === "completed").length,
    avg: all.length ? Math.round(all.reduce((a, r) => a + Number(r.progress), 0) / all.length) : 0,
  };
  const f = (k: string, l: string) => <Link className={s.link} aria-current={estado === k ? "page" : undefined} href={`/desempeno/planes?empresa=${ctx.current.organization_id}${k ? `&estado=${k}` : ""}`}>{t(l)}</Link>;
  return <main className={s.page}>
    <header className={s.hero}>
      <p className={s.eyebrow}>{t("Desempeño y carrera")}</p>
      <h1>{t("Seguimiento de objetivos")}</h1>
      <p className={s.lead}>{t("Avance, aprobaciones pendientes, riesgos y vencimientos de los planes de tu equipo.")}</p>
      <nav className={s.rowActions}><Link className={s.link} href="/desempeno">{t("← Mis evaluaciones")}</Link></nav>
    </header>
    <section className={s.kpis} aria-label={t("Indicadores de cumplimiento")}>
      <div className={s.kpi}><strong>{kpi.total}</strong><span>{t("Objetivos")}</span></div>
      <div className={s.kpi}><strong>{kpi.avg}%</strong><span>{t("Avance promedio")}</span></div>
      <div className={s.kpi}><strong>{kpi.pending}</strong><span>{t("Por aprobar")}</span></div>
      <div className={s.kpi}><strong className={kpi.risk ? s.warn : undefined}>{kpi.risk}</strong><span>{t("En riesgo")}</span></div>
      <div className={s.kpi}><strong className={kpi.overdue ? s.bad : undefined}>{kpi.overdue}</strong><span>{t("Vencidos")}</span></div>
      <div className={s.kpi}><strong>{kpi.done}</strong><span>{t("Cumplidos")}</span></div>
    </section>
    <section className={s.panel}>
      <nav className={s.rowActions} aria-label={t("Filtrar")}>{f("", "Todos")}{f("pending_approval", "Por aprobar")}{f("at_risk", "En riesgo")}{f("vencidos", "Vencidos")}{f("active", "Activos")}{f("completed", "Cumplidos")}</nav>
      {error ? <p role="alert" className={s.bad}>{t("No se pudieron cargar los objetivos.")}</p> : !rows.length ? <p className={s.empty}>{t("No hay objetivos en esta vista.")}</p> :
        <div className={s.tableWrap}><table className={s.table}>
          <thead><tr><th>{t("Colaborador")}</th><th>{t("Objetivo")}</th><th>{t("Tipo")}</th><th>{t("Estado")}</th><th>{t("Avance")}</th><th>{t("Vence")}</th><th>{t("Último avance")}</th></tr></thead>
          <tbody>{rows.map(r => <tr key={r.plan_id}>
            <td><Link className={s.link} href={`/desempeno/planes/${r.subject_id}`}>{r.display_name ?? t("Colaborador")}</Link></td>
            <td>{r.objective}</td><td>{t(TYPE[r.plan_type] ?? r.plan_type)}</td>
            <td><span className={r.overdue || r.state === "at_risk" ? s.badgeWarn : s.badge}>{t(STATE[r.state] ?? r.state)}{r.overdue ? ` · ${t("Vencido")}` : ""}</span></td>
            <td>{Number(r.progress)}%</td><td>{r.due_on ?? "—"}</td>
            <td>{r.last_checkin ? new Date(r.last_checkin).toLocaleDateString(locale) : "—"}</td>
          </tr>)}</tbody>
        </table></div>}
    </section>
  </main>;
}
