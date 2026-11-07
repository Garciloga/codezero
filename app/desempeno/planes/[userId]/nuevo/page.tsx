import { localeContext } from "../../../../../lib/localization/server";
import { performanceText } from "../../../../../lib/perf/i18n";
import { notFound } from "next/navigation";
import { cookies } from "next/headers";
import { createServerSupabase } from "../../../../../lib/supabase-server";
import { getSkillsGap } from "../../../actions";
import { PlanEditor } from "../../../_components/PlanEditor";
import s from "../../../desempeno.module.css";

export default async function NuevoPlanPage({
  params,
  searchParams,
}: {
  params: Promise<{ userId: string }>;
  searchParams: Promise<{ ciclo?: string; empresa?: string }>;
}) {
  const { userId } = await params;
  const {locale}=await localeContext();
  const t=(value:string)=>performanceText(locale,value);
  const { ciclo, empresa } = await searchParams;
  const supabase = await createServerSupabase();

  const { data: memberships } = await supabase.from("organization_memberships")
    .select("organization_id").eq("user_id", userId).eq("active", true);
  const access = await Promise.all((memberships ?? []).map(m =>
    supabase.rpc("has_module_access", { p_org: m.organization_id, p_entitlement: "performance_reviews" })));
  const permittedOrgs = (memberships ?? []).filter((_,i)=>access[i]?.data===true);
  const { data: cycle } = ciclo ? await supabase.from("perf_review_cycles")
    .select("id,organization_id").eq("id",ciclo).maybeSingle() : {data:null};
  const savedOrg = (await cookies()).get("codezero_organization")?.value;
  const orgId = cycle?.organization_id ?? permittedOrgs.find(m=>m.organization_id===empresa)?.organization_id
    ?? permittedOrgs.find(m=>m.organization_id===savedOrg)?.organization_id
    ?? permittedOrgs[0]?.organization_id;
  if (!orgId || !permittedOrgs.some(m=>m.organization_id===orgId) || (ciclo && !cycle)) notFound();
  const gaps = ciclo ? await getSkillsGap(ciclo, userId) : null;

  return (
    <main className={`${s.page} ${s.narrow}`}>
      <header className={s.hero}>
        <p className={s.eyebrow}>{t("Plan de carrera · OKR")}</p>
        <header className="gx-heading"><h1>{t("Nuevo objetivo de desarrollo")}</h1></header>
      </header>
      <PlanEditor organizationId={orgId} subjectId={userId} cycleId={ciclo ?? null} gaps={gaps?.ok ? gaps.data : []} />
    </main>
  );
}
