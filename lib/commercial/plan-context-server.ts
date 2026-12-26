import "server-only";
import { createServerSupabase } from "../supabase-server";
import { accessDecision, PLANS } from "./garciloga-360-plans.mjs";

export type PlanContext = ReturnType<typeof accessDecision> & { legacyPlan: boolean };

const ROLE: Record<string, "admin" | "manager" | "employee"> = {
  owner: "admin", admin: "admin", manager: "manager", supervisor: "manager", learner: "employee",
};

/**
 * Plan-aware access for the signed-in user in one organization. Legacy contracts
 * (starter/pro/enterprise) keep the existing entitlement logic: this returns legacyPlan=true and
 * callers must not narrow those rights. Any read error is treated as a connection error: no premium.
 */
export async function planContextFor(organizationId: string): Promise<PlanContext | null> {
  try {
    const supabase = await createServerSupabase();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return null;
    const [{ data: membership, error: mErr }, { data: contract, error: cErr }] = await Promise.all([
      supabase.from("organization_memberships").select("role,active").eq("organization_id", organizationId).eq("user_id", user.id).maybeSingle(),
      supabase.from("organization_contracts").select("plan_name,active,valid_until").eq("organization_id", organizationId).maybeSingle(),
    ]);
    if (mErr || cErr) return { ...accessDecision({ planKey: "empresa_free", role: "employee", contractStatus: "unknown", seatStatus: "unassigned", connectionError: true }), legacyPlan: false };
    const planKey = contract?.plan_name ?? "empresa_free";
    if (!(planKey in PLANS)) return { ...accessDecision({ planKey: "empresa_free", role: ROLE[membership?.role ?? ""] , contractStatus: "active", seatStatus: "active" }), legacyPlan: true };
    const contractStatus = !contract ? "unknown" : contract.active && new Date(contract.valid_until) > new Date() ? "active" : contract.active ? "cancelled" : "suspended";
    return {
      ...accessDecision({ planKey, role: ROLE[membership?.role ?? ""], contractStatus, seatStatus: membership?.active ? "active" : "unassigned" }),
      legacyPlan: false,
    };
  } catch {
    return { ...accessDecision({ planKey: "empresa_free", role: "employee", contractStatus: "unknown", seatStatus: "unassigned", connectionError: true }), legacyPlan: false };
  }
}
