import { notFound, redirect } from "next/navigation";
import { screeningEnabled } from "../../lib/screening/feature";
import { createServerSupabase } from "../../lib/supabase-server";

// Screening files are visible only to licensed active owner/admin (RLS: screening_is_admin).
export default async function ScreeningLayout({ children }: { children: React.ReactNode }) {
  if (!screeningEnabled()) notFound();
  const supabase = await createServerSupabase();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { data } = await supabase.from("organization_memberships").select("organization_id")
    .eq("user_id", user.id).eq("active", true).in("role", ["owner", "admin"]);
  // Operator licence: owner/admin role AND an assigned `screening` seat (same rule as the RPCs/RLS).
  const access = await Promise.all((data ?? []).map(m => supabase.rpc("has_module_access", { p_org: m.organization_id, p_entitlement: "screening" })));
  if (!access.some(r => r.data === true)) notFound();
  return children;
}
