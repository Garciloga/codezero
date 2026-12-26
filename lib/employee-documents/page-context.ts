import "server-only";
import {cookies} from "next/headers";
import {redirect} from "next/navigation";
import {createServerSupabase} from "../supabase-server";

/**
 * Empresa activa para las páginas /documentos. El archivero está incluido en todos los planes,
 * así que NO exige un derecho comercial: basta una membresía activa. La autorización real
 * (rol, equipo directo y visibilidad) se vuelve a comprobar en lib/employee-documents/server.ts.
 */
export async function documentsPageContext(requestedOrg?: string) {
  const supabase = await createServerSupabase();
  const {data: {user}} = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const {data: memberships} = await supabase.from("organization_memberships").select("organization_id,role").eq("user_id", user.id).eq("active", true);
  const list = memberships ?? [];
  if (!list.length || (requestedOrg && !list.some(m => m.organization_id === requestedOrg))) return null;
  const cookieOrg = (await cookies()).get("codezero_organization")?.value;
  const chosen = list.find(m => m.organization_id === requestedOrg) ?? list.find(m => m.organization_id === cookieOrg) ?? list[0];
  const {data: org} = await supabase.from("organizations").select("name").eq("id", chosen.organization_id).maybeSingle();
  const role = String(chosen.role);
  return {
    userId: user.id, organizationId: String(chosen.organization_id), organizationName: (org?.name as string | undefined) ?? "Empresa", role,
    isAdmin: role === "owner" || role === "admin", isLeader: role === "manager" || role === "supervisor",
  };
}
