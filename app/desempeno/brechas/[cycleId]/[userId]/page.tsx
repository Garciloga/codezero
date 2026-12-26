import Link from "next/link";
import { localeContext } from "../../../../../lib/localization/server";
import { performanceText } from "../../../../../lib/perf/i18n";
import { notFound } from "next/navigation";
import { createServerSupabase } from "../../../../../lib/supabase-server";
import { label } from "../../../../../lib/perf/competencies";
import { getSkillsGap } from "../../../actions";
import { SkillsGapDashboard } from "../../../_components/SkillsGapDashboard";
import { GapLearning, type Rec } from "../../../_components/GapLearning";
import s from "../../../desempeno.module.css";

export default async function BrechasPage({ params }: { params: Promise<{ cycleId: string; userId: string }> }) {
  const { cycleId, userId } = await params;
  const {locale}=await localeContext();
  const t=(value:string)=>performanceText(locale,value);
  const res = await getSkillsGap(cycleId, userId);
  if (!res.ok) notFound();
  const sb = await createServerSupabase();
  const { data: cycle } = await sb.from("perf_review_cycles").select("organization_id,name").eq("id", cycleId).maybeSingle();
  if (!cycle) notFound();
  const [{ data: recData }, { data: canManage }, { data: plans }] = await Promise.all([
    sb.rpc("perf_gap_recommendations", { p_cycle: cycleId, p_subject: userId }),
    sb.rpc("perf_can_manage", { p_org: cycle.organization_id, p_subject: userId }),
    sb.from("perf_development_plans").select("id,objective").eq("subject_id", userId).eq("organization_id", cycle.organization_id).in("state", ["draft", "pending_approval", "active", "at_risk"]),
  ]);
  const recs: Rec[] = ((recData ?? []) as Omit<Rec, "competency_label">[]).map(r => ({ ...r, competency_label: label(r.competency_key), gap: Number(r.gap), required_level: Number(r.required_level), current_level: r.current_level == null ? null : Number(r.current_level) }));

  return (
    <main className={s.page}>
      <header className={s.hero}>
        <p className={s.eyebrow}>{t("Desempeño y carrera")} · {cycle.name}</p>
        <header className="gx-heading"><h1>{t("Skills Gap Analysis")}</h1></header>
        <p className={s.lead}>{t("Nivel actual ponderado con los pesos del ciclo vs. nivel requerido por el puesto. Las fuentes anónimas solo cuentan con 3 o más respuestas.")}</p>
        <nav className={s.rowActions}>
          <Link className={s.link} href={`/desempeno/historial/${userId}`}>{t("Historial")}</Link>
          <Link className={s.link} href={`/desempeno/carrera/${userId}`}>{t("Preparación de carrera")}</Link>
        </nav>
      </header>
      <SkillsGapDashboard rows={res.data} planHref={`/desempeno/planes/${userId}/nuevo?ciclo=${cycleId}`} />
      <section className={s.panel}>
        <h2>{t("Formación recomendada")}</h2>
        <p className={s.muted}>{t("Prioridad alta: brecha de 2 niveles o más, o de 1 nivel o más en una competencia de peso alto para el puesto. Las actividades salen del catálogo activo de Academia.")}</p>
        <GapLearning cycleId={cycleId} subjectId={userId} recs={recs} canAssign={canManage === true} plans={plans ?? []} />
      </section>
    </main>
  );
}
