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
  searchParams: Promise<{ ciclo?: string; empresa?: string; plan?: string; tipo?: string; puesto?: string }>;
}) {
  const { userId } = await params;
  const {locale}=await localeContext();
  const t=(value:string)=>performanceText(locale,value);
  const { ciclo: cicloParam, empresa, plan: planId, tipo, puesto } = await searchParams;
  const supabase = await createServerSupabase();
  const { data: existing } = planId && /^[0-9a-f-]{36}$/i.test(planId) ? await supabase.from("perf_development_plans")
    .select("id,organization_id,cycle_id,objective,description,due_on,plan_type,owner_id,target_position_key,state,perf_plan_key_results(id,competency_key,description,start_value,target_value,current_value,unit,position,due_on,owner_id)")
    .eq("id", planId).eq("subject_id", userId).maybeSingle() : { data: null };
  if (planId && (!existing || ["completed", "cancelled", "archived"].includes(existing.state))) notFound();
  const ciclo = cicloParam ?? existing?.cycle_id ?? undefined;

  const { data: memberships } = await supabase.from("organization_memberships")
    .select("organization_id").eq("user_id", userId).eq("active", true);
  const access = await Promise.all((memberships ?? []).map(m =>
    supabase.rpc("has_module_access", { p_org: m.organization_id, p_entitlement: "performance_reviews" })));
  const permittedOrgs = (memberships ?? []).filter((_,i)=>access[i]?.data===true);
  const { data: cycle } = ciclo ? await supabase.from("perf_review_cycles")
    .select("id,organization_id").eq("id",ciclo).maybeSingle() : {data:null};
  const savedOrg = (await cookies()).get("codezero_organization")?.value;
  const orgId = existing?.organization_id ?? cycle?.organization_id ?? permittedOrgs.find(m=>m.organization_id===empresa)?.organization_id
    ?? permittedOrgs.find(m=>m.organization_id===savedOrg)?.organization_id
    ?? permittedOrgs[0]?.organization_id;
  if (!orgId || !permittedOrgs.some(m=>m.organization_id===orgId) || (ciclo && !cycle)) notFound();
  const gaps = ciclo ? await getSkillsGap(ciclo, userId) : null;
  const [{ data: canManage }, { data: members }] = await Promise.all([
    supabase.rpc("perf_can_manage", { p_org: orgId, p_subject: userId }),
    supabase.from("organization_memberships").select("user_id,display_name").eq("organization_id", orgId).eq("active", true).order("display_name"),
  ]);
  const initial = existing ? { id: existing.id, objective: existing.objective, description: existing.description, dueOn: existing.due_on,
    planType: existing.plan_type as "development", ownerId: existing.owner_id, targetPositionKey: existing.target_position_key, cycleId: existing.cycle_id,
    keyResults: [...existing.perf_plan_key_results].sort((a, b) => a.position - b.position).map(k => ({ id: k.id, competency_key: k.competency_key,
      description: k.description, start_value: Number(k.start_value), target_value: Number(k.target_value), current_value: Number(k.current_value),
      unit: k.unit, due_on: k.due_on, owner_id: k.owner_id })) } : null;
  const planType = (["development", "improvement", "career", "okr"].includes(tipo ?? "") ? tipo : undefined) as "development" | undefined;

  return (
    <main className={`${s.page} ${s.narrow}`}>
      <header className={s.hero}>
        <p className={s.eyebrow}>{t("Plan de carrera · OKR")}</p>
        <header className="gx-heading"><h1>{existing ? t("Editar objetivo") : t("Nuevo objetivo de desarrollo")}</h1></header>
        {!canManage && <p className={s.lead}>{t("Tu líder revisa y aprueba los objetivos antes de activarlos.")}</p>}
      </header>
      <PlanEditor organizationId={orgId} subjectId={userId} cycleId={ciclo ?? null} gaps={gaps?.ok ? gaps.data : []}
        canManage={canManage === true} initial={initial} defaultType={planType} targetPositionKey={puesto && /^[a-z0-9_-]{2,90}$/.test(puesto) ? puesto : null}
        members={(members ?? []).map(m => ({ id: m.user_id, label: m.display_name ?? m.user_id.slice(0, 8) }))} />
    </main>
  );
}
