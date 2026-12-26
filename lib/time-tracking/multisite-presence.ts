import type { createAdminSupabase } from "../admin";
import { resolveMultisitePresence } from "./multisite-presence-policy.mjs";

type Admin = ReturnType<typeof createAdminSupabase>;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export type EffectivePolicy = { source: "ORGANIZATION" | "DEPARTMENT" | "EMPLOYEE"; mode: "REQUIRED" | "NOT_REQUIRED"; authorizedBranchIds: string[] };
export type SiteDecision =
  | { kind: "LEGACY" }
  | { kind: "NOT_REQUIRED"; source: EffectivePolicy["source"] }
  | { kind: "VERIFY"; branchId: string; source: EffectivePolicy["source"] }
  | { kind: "BLOCKED"; reason: string; source: EffectivePolicy["source"] };

export async function effectivePresencePolicy(admin: Admin, organizationId: string, employeeId: string): Promise<EffectivePolicy | null> {
  const { data, error } = await admin.rpc("tt_resolve_presence_policy", { p_org: organizationId, p_employee: employeeId });
  if (error) throw new Error("PRESENCE_POLICY_UNAVAILABLE");
  return (data as EffectivePolicy | null) ?? null;
}

/**
 * Decide the site of one clock-in from a server snapshot. The site comes from the branch bound
 * to the rotating QR token (tenant-scoped lookup), never from a client field. With a single
 * authorized site and no token, that site is used so the verifier can answer "QR required".
 */
export async function decideClockInSite(admin: Admin, args: {
  organizationId: string; employee: { id: string; organization_id: string; active: boolean }; token: unknown; policy: EffectivePolicy | null;
}): Promise<SiteDecision> {
  const { policy } = args;
  if (!policy) return { kind: "LEGACY" };
  const ids = policy.authorizedBranchIds;
  let requested: string | null = null;
  if (typeof args.token === "string" && UUID.test(args.token)) {
    const { data, error } = await admin.from("tt_presence_shield_challenges").select("branch_id")
      .eq("organization_id", args.organizationId).eq("token", args.token).maybeSingle();
    if (error) throw new Error("PRESENCE_CHALLENGE_UNAVAILABLE");
    requested = data?.branch_id ?? null;
    if (!requested) return { kind: "BLOCKED", reason: "PRESENCE_QR_EXPIRED", source: policy.source };
  } else if (ids.length === 1) requested = ids[0];
  const lookup = [...new Set([...ids, ...(requested ? [requested] : [])])];
  const [{ data: branches, error: be }, { data: settings, error: se }] = await Promise.all([
    lookup.length ? admin.from("tt_branches").select("id,organization_id,active").eq("organization_id", args.organizationId).in("id", lookup) : Promise.resolve({ data: [], error: null }),
    lookup.length ? admin.from("tt_presence_settings").select("branch_id,enabled").eq("organization_id", args.organizationId).in("branch_id", lookup) : Promise.resolve({ data: [], error: null }),
  ]);
  if (be || se) throw new Error("PRESENCE_POLICY_UNAVAILABLE");
  const enabled = new Set((settings ?? []).filter(s => s.enabled).map(s => s.branch_id));
  const decision = resolveMultisitePresence({
    organizationId: args.organizationId, employeeId: args.employee.id, employee: args.employee,
    policy: { organization_id: args.organizationId, employee_id: args.employee.id, mode: policy.mode, authorized_branch_ids: ids },
    branches: (branches ?? []).map(b => ({ ...b, presence_enabled: enabled.has(b.id) })),
    requestedBranchId: policy.mode === "NOT_REQUIRED" ? null : requested,
  });
  if (decision.decision === "NOT_REQUIRED") return { kind: "NOT_REQUIRED", source: policy.source };
  if (decision.decision === "VERIFY_GPS_QR" && decision.branchId) return { kind: "VERIFY", branchId: decision.branchId, source: policy.source };
  return { kind: "BLOCKED", reason: decision.reason === "AUTHORIZED_BRANCH_REQUIRED" ? "PRESENCE_QR_REQUIRED" : decision.reason, source: policy.source };
}
