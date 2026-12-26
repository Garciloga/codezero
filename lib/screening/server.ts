import "server-only";
import { notFound, redirect } from "next/navigation";
import { createServerSupabase } from "../supabase-server";
import type { Permission } from "./model";

export type ScreeningRole = { organizationId: string; name: string; role: string; permissions: Permission[] };

/** Signed-in operator context. The database remains the authority on every read and write. */
export async function screeningContext(preferredOrg?: string | null) {
  const supabase = await createServerSupabase();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { data } = await supabase.rpc("screening_my_roles");
  const roles = ((data as ScreeningRole[] | null) ?? []);
  // Legacy owner/admin access (foundation) keeps working even before the license/role layer is configured.
  if (!roles.length) {
    const { data: m } = await supabase.from("organization_memberships").select("organization_id,organizations(name)")
      .eq("user_id", user.id).eq("active", true).in("role", ["owner", "admin"]);
    for (const row of (m ?? []) as unknown as { organization_id: string; organizations: { name: string } | null }[])
      roles.push({ organizationId: row.organization_id, name: row.organizations?.name ?? "", role: "admin_legacy", permissions: ["case.read", "case.write", "check.update"] });
  }
  const current = roles.find(r => r.organizationId === preferredOrg) ?? roles[0] ?? null;
  const can = (p: Permission) => !!current?.permissions.includes(p);
  return { supabase, user, roles, current, can };
}

export async function requireScreening(preferredOrg: string | null | undefined, perm: Permission) {
  const ctx = await screeningContext(preferredOrg);
  if (!ctx.current || !ctx.can(perm)) notFound();
  return ctx as typeof ctx & { current: ScreeningRole };
}

export function dateLocale(locale: string) {
  return locale === "en" ? "en-US" : locale === "pt" ? "pt-BR" : locale === "fr" ? "fr-FR" : "es-MX";
}
