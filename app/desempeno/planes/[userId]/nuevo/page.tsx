import { notFound } from "next/navigation";
import { createServerSupabase } from "../../../../../lib/supabase-server";
import { getSkillsGap } from "../../../actions";
import { PlanEditor } from "../../../_components/PlanEditor";
import s from "../../../desempeno.module.css";

export default async function NuevoPlanPage({
  params,
  searchParams,
}: {
  params: Promise<{ userId: string }>;
  searchParams: Promise<{ ciclo?: string }>;
}) {
  const { userId } = await params;
  const { ciclo } = await searchParams;
  const supabase = await createServerSupabase();

  const { data: m } = await supabase
    .from("organization_memberships")
    .select("organization_id")
    .eq("user_id", userId)
    .eq("active", true)
    .limit(1)
    .maybeSingle();
  if (!m) notFound();

  const gaps = ciclo ? await getSkillsGap(ciclo, userId) : null;

  return (
    <main className={`${s.page} ${s.narrow}`}>
      <header className={s.hero}>
        <p className={s.eyebrow}>Plan de carrera · OKR</p>
        <h1>Nuevo objetivo de desarrollo</h1>
      </header>
      <PlanEditor organizationId={m.organization_id} subjectId={userId} cycleId={ciclo ?? null} gaps={gaps?.ok ? gaps.data : []} />
    </main>
  );
}
