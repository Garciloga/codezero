import { notFound } from "next/navigation";
import { getSkillsGap } from "../../../actions";
import { SkillsGapDashboard } from "../../../_components/SkillsGapDashboard";
import s from "../../../desempeno.module.css";

export default async function BrechasPage({ params }: { params: Promise<{ cycleId: string; userId: string }> }) {
  const { cycleId, userId } = await params;
  const res = await getSkillsGap(cycleId, userId);
  if (!res.ok) notFound();

  return (
    <main className={s.page}>
      <header className={s.hero}>
        <p className={s.eyebrow}>Desempeño y carrera</p>
        <h1>Skills Gap Analysis</h1>
        <p className={s.lead}>Nivel actual (líder 50% · auto 20% · 360° 30%) vs. nivel requerido por el puesto.</p>
      </header>
      <SkillsGapDashboard rows={res.data} planHref={`/desempeno/planes/${userId}/nuevo?ciclo=${cycleId}`} />
    </main>
  );
}
