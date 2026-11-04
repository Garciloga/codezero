import { notFound } from "next/navigation";
import { getSkillsGap } from "../../../actions";
import { SkillsGapDashboard } from "../../../_components/SkillsGapDashboard";

export default async function BrechasPage({ params }: { params: Promise<{ cycleId: string; userId: string }> }) {
  const { cycleId, userId } = await params;
  const res = await getSkillsGap(cycleId, userId);
  if (!res.ok) notFound();

  return (
    <main className="mx-auto max-w-6xl space-y-6 p-6">
      <header>
        <h1 className="text-2xl font-semibold text-slate-900">Skills Gap Analysis</h1>
        <p className="text-sm text-slate-500">Nivel actual (líder 50% · auto 20% · 360° 30%) vs. nivel requerido por el puesto.</p>
      </header>
      <SkillsGapDashboard rows={res.data} planHref={`/desempeno/planes/${userId}/nuevo?ciclo=${cycleId}`} />
    </main>
  );
}
