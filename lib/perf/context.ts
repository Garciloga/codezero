import "server-only";
import { cookies } from "next/headers";
import { createServerSupabase } from "../supabase-server";

export type PerfOrg = { organization_id: string; role: string; reports_to: string | null; name: string };

/** Organizaciones donde la persona tiene licencia de Desempeño, y la seleccionada. RLS aplica en cada lectura. */
export async function perfContext(requestedOrg?: string | null) {
  const supabase = await createServerSupabase();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;
  const { data: memberships } = await supabase.from("organization_memberships")
    .select("organization_id,role,reports_to").eq("user_id", user.id).eq("active", true);
  const checks = await Promise.all((memberships ?? []).map(m =>
    supabase.rpc("has_module_access", { p_org: m.organization_id, p_entitlement: "performance_reviews" })));
  const licensed = (memberships ?? []).filter((_, i) => checks[i]?.data === true);
  if (!licensed.length) return null;
  const { data: orgs } = await supabase.from("organizations").select("id,name").in("id", licensed.map(m => m.organization_id));
  const list: PerfOrg[] = licensed.map(m => ({ ...m, reports_to: m.reports_to ?? null,
    name: orgs?.find(o => o.id === m.organization_id)?.name ?? "Empresa" }));
  const cookieOrg = (await cookies()).get("codezero_organization")?.value;
  const current = list.find(m => m.organization_id === requestedOrg) ?? list.find(m => m.organization_id === cookieOrg) ?? list[0];
  return { supabase, user, orgs: list, current, isAdmin: current.role === "owner" || current.role === "admin" };
}
