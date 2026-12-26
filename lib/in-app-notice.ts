import "server-only";
/** Avisos en la bandeja con `notify_in_app` (idempotente por clave). Nunca lanza: un aviso no bloquea la acción. */
import type {createAdminSupabase} from "./admin";
export type InAppNotice = {userId: string; dedupe: string; category: "operations" | "message"; title: string; href: string};
export async function notifyInApp(admin: ReturnType<typeof createAdminSupabase>, notices: InAppNotice[]) {
  await Promise.all(notices.map(async n => {
    try { await admin.rpc("notify_in_app", {p_user: n.userId, p_dedupe: n.dedupe, p_category: n.category, p_title: n.title, p_href: n.href}); } catch { /* best-effort */ }
  }));
}
/** Owners y admins activos de la empresa, sin las personas excluidas. */
export async function companyAdmins(admin: ReturnType<typeof createAdminSupabase>, org: string, except: string[] = []): Promise<string[]> {
  const {data} = await admin.from("organization_memberships").select("user_id").eq("organization_id", org).eq("active", true).in("role", ["owner", "admin"]).limit(50);
  return (data ?? []).map(m => String(m.user_id)).filter(id => !except.includes(id));
}
