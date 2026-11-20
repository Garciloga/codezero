import { localeContext } from "../../../../../lib/localization/server";
import { performanceText } from "../../../../../lib/perf/i18n";
import { notFound } from "next/navigation";
import { getSkillsGap } from "../../../actions";
import { SkillsGapDashboard } from "../../../_components/SkillsGapDashboard";
import Link from "next/link";
import { createServerSupabase } from "../../../../../lib/supabase-server";
import { courseAssignmentsEnabled } from "../../../../../lib/course-assignments";
import { COMPETENCY_LABELS } from "../../../../../lib/perf/competencies";
import { courseAssignmentHref, gapLearningSuggestions } from "../../../../../lib/perf/gap-learning";
import { historyTrends, type HistoryRow } from "../../../../../lib/perf/history";
import s from "../../../desempeno.module.css";

export default async function BrechasPage({ params }: { params: Promise<{ cycleId: string; userId: string }> }) {
  const { cycleId, userId } = await params;
  const {locale}=await localeContext();
  const t=(value:string)=>performanceText(locale,value);
  const res = await getSkillsGap(cycleId, userId);
  if (!res.ok) notFound();
  // Leaders only (the gap RPC already authorized subject-or-leader); suggestions use review gaps only.
  const supabase = await createServerSupabase();
  const [{ data: { user } }, { data: cycle }] = await Promise.all([
    supabase.auth.getUser(),
    supabase.from("perf_review_cycles").select("organization_id").eq("id", cycleId).maybeSingle(),
  ]);
  const suggestions = user && user.id !== userId && cycle && courseAssignmentsEnabled()
    ? gapLearningSuggestions(res.data) : [];
  // Closed 360 cycles only; same access and re-identification rules as the gap itself.
  const { data: historyData } = cycle
    ? await supabase.rpc("perf_360_history", { p_org: cycle.organization_id, p_subject: userId })
    : { data: null };
  const history = historyTrends((Array.isArray(historyData) ? historyData : []) as HistoryRow[]);

  return (
    <main className={s.page}>
      <header className={s.hero}>
        <p className={s.eyebrow}>{t("Desempeño y carrera")}</p>
        <header className="gx-heading"><h1>{t("Skills Gap Analysis")}</h1></header>
        <p className={s.lead}>{t("Nivel actual (líder 50% · auto 20% · 360° 30%) vs. nivel requerido por el puesto.")}</p>
      </header>
      <SkillsGapDashboard rows={res.data} planHref={`/desempeno/planes/${userId}/nuevo?ciclo=${cycleId}`} />
      {suggestions.length > 0 && cycle && <section className={s.panel} aria-labelledby="learning-h">
        <h2 id="learning-h">Formación sugerida</h2>
        <p className={s.muted}>Basada solo en las brechas de esta evaluación. Asignar un curso no evalúa ni certifica; acuérdalo con la persona en su plan de desarrollo.</p>
        <ul className={s.list}>{suggestions.map(g => <li key={g.competency}>
          <span className={s.name}>{COMPETENCY_LABELS[g.competency] ?? g.competency}</span>{" "}
          <span className={s.muted}>· brecha {g.gap.toFixed(2)}</span>{" "}
          <Link className={s.link} href={courseAssignmentHref(cycle.organization_id, userId, g)}>Asignar curso de Academia</Link>
        </li>)}</ul>
      </section>}
      {history.cycles.length >= 2 && <section className={s.panel} aria-labelledby="history-h">
        <h2 id="history-h">Evolución en ciclos 360° cerrados</h2>
        <p className={s.muted}>Nivel actual por competencia en cada ciclo 360° cerrado ({history.cycles.map(c => c.name).join(" → ")}). Solo se comparan ciclos cerrados; un guion indica que no hubo datos suficientes.</p>
        <ul className={s.list}>{history.trends.map(tr => <li key={tr.competency}>
          <span className={s.name}>{COMPETENCY_LABELS[tr.competency] ?? tr.competency}</span>{" "}
          <span className={s.muted}>· {tr.points.map(p => p.level == null ? "—" : p.level.toFixed(2)).join(" → ")}
            {tr.change != null && ` · cambio ${tr.change > 0 ? "+" : ""}${tr.change.toFixed(2)}`}</span>
        </li>)}</ul>
      </section>}
    </main>
  );
}
