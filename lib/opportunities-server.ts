import {suiteModuleAccess} from './suite/modules-server';
import { createAdminSupabase } from "./admin";
import { opportunitiesIncluded } from "./opportunity-pricing";

export function opportunitiesEnabled(env: Record<string, string | undefined> = process.env) {
  return env.GARCILOGA_OPPORTUNITIES === "1";
}

type Session = { user: { id: string }; profile: { status?: string; role?: string; plan_name?: string } };

/** Enterprise/operators include it. Pro receives a price discount, never a free entitlement. */
export async function hasOpportunitiesAccess(session: Session) {
  if (session.profile.status !== "active") return false;
  if (opportunitiesIncluded(session.profile)) return true;
  const { data } = await createAdminSupabase().from("account_addons").select("status,paid_until")
    .eq("user_id", session.user.id).eq("addon_key", "opportunities").maybeSingle();
  if(data?.status === "active" && Date.parse(data.paid_until??'') > Date.now())return true;
  return suiteModuleAccess(session.user.id,"opportunities");
}
