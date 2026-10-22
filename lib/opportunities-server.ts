import { createAdminSupabase } from "./admin";
import { hasCustomerSuccessCourse } from "./customer-success-course";

export function opportunitiesEnabled(env: Record<string, string | undefined> = process.env) {
  return env.GARCILOGA_OPPORTUNITIES === "1";
}

type Session = { user: { id: string }; profile: { status?: string; role?: string; plan_name?: string } };

/** Premium access: Pro/Enterprise (and platform owner/admin) include it; otherwise an active `opportunities` add-on. */
export async function hasOpportunitiesAccess(session: Session) {
  if (session.profile.status !== "active") return false;
  if (hasCustomerSuccessCourse(session.profile)) return true;
  const { data } = await createAdminSupabase().from("account_addons").select("status")
    .eq("user_id", session.user.id).eq("addon_key", "opportunities").maybeSingle();
  return data?.status === "active";
}
