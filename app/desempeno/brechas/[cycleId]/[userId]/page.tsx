import { localeContext } from "../../../../../lib/localization/server";
import { performanceText } from "../../../../../lib/perf/i18n";
import { notFound } from "next/navigation";
import { getSkillsGap } from "../../../actions";
import { SkillsGapDashboard } from "../../../_components/SkillsGapDashboard";
import s from "../../../desempeno.module.css";

export default async function BrechasPage({ params }: { params: Promise<{ cycleId: string; userId: string }> }) {
  const { cycleId, userId } = await params;
  const {locale}=await localeContext();
  const t=(value:string)=>performanceText(locale,value);
  const res = await getSkillsGap(cycleId, userId);
  if (!res.ok) notFound();

  return (
    <main className={s.page}>
      <header className={s.hero}>
        <p className={s.eyebrow}>{t("Desempeño y carrera")}</p>
        <header className="gx-heading"><h1>{t("Skills Gap Analysis")}</h1></header>
        <p className={s.lead}>{t("Nivel actual (líder 50% · auto 20% · 360° 30%) vs. nivel requerido por el puesto.")}</p>
      </header>
      <SkillsGapDashboard rows={res.data} planHref={`/desempeno/planes/${userId}/nuevo?ciclo=${cycleId}`} />
    </main>
  );
}
