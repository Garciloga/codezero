import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { createServerSupabase } from "../supabase-server";

/** Empresa activa con Inventory Assets u Operations. La autorización real sigue en las RPC (membresía, licencia, asiento y ubicación). */
export async function inventoryContext(requestedOrg?: string) {
  const supabase = await createServerSupabase();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { data: memberships } = await supabase.from("organization_memberships").select("organization_id,role").eq("user_id", user.id).eq("active", true);
  const rows = memberships ?? [];
  const checks = await Promise.all(rows.map(async m => {
    const [a, o] = await Promise.all([
      supabase.rpc("has_module_access", { p_org: m.organization_id, p_entitlement: "inventory_assets" }),
      supabase.rpc("has_module_access", { p_org: m.organization_id, p_entitlement: "inventory_operations" }),
    ]);
    return { assets: a.data === true, operations: o.data === true };
  }));
  const licensed = rows.map((m, i) => ({ ...m, ...checks[i] })).filter(m => m.assets || m.operations);
  if (!licensed.length || (requestedOrg && !licensed.some(m => m.organization_id === requestedOrg))) return null;
  const cookieOrg = (await cookies()).get("codezero_organization")?.value;
  const org = licensed.find(m => m.organization_id === requestedOrg) ?? licensed.find(m => m.organization_id === cookieOrg) ?? licensed[0];
  const { data: orgRow } = await supabase.from("organizations").select("name").eq("id", org.organization_id).maybeSingle();
  return {
    supabase, userId: user.id, organizationId: org.organization_id as string,
    organizationName: (orgRow?.name as string) ?? "Empresa", role: org.role as string,
    assets: org.assets, operations: org.operations,
  };
}
