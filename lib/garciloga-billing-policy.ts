/**
 * Subscription access is determined server-side. An expired premium entitlement
 * never deletes progress, revokes login, or changes the underlying billing record.
 *
 * Legacy/manual grants (no Stripe subscription ID) stay valid until a separate
 * manual-expiry model exists. They must never be mistaken for Stripe subscribers.
 */
export type BillingProfile = {
  role?: string | null;
  status?: string | null;
  plan_name?: string | null;
  billing_status?: string | null;
  stripe_subscription_id?: string | null;
  paid_access_until?: string | null;
};
export type BillingDecision = {
  effectivePlan: string;
  blocked: boolean;
  reason: "none" | "inactive" | "paid_period_ended" | "payment_unverified" | "billing_stopped";
};
const paid = new Set(["starter", "pro", "enterprise"]);
// A failed charge cannot erase an already paid period. The paid-through timestamp\n// is authoritative even if Stripe has changed status to unpaid before period-end.\nconst eligible = new Set(["active", "trialing", "past_due", "unpaid"]);
export function resolvePersonalBillingAccess(
  profile: BillingProfile,
  nowMs: number = Date.now(),
  enforce: boolean = true,
): BillingDecision {
  if (profile.status !== "active")
    return { effectivePlan: "free", blocked: false, reason: "inactive" };
  const plan = profile.plan_name ?? "free";
  if (!paid.has(plan) || profile.role === "owner" || profile.role === "admin" || !enforce)
    return { effectivePlan: plan, blocked: false, reason: "none" };
  // Explicit manual owner grants have no Stripe subscription; preserve them.
  if (!profile.stripe_subscription_id) {
    if (["canceled", "unpaid", "incomplete", "incomplete_expired", "paused"].includes(profile.billing_status ?? ""))
      return { effectivePlan: "free", blocked: true, reason: "billing_stopped" };
    return { effectivePlan: plan, blocked: false, reason: "none" };
  }
  if (!eligible.has(profile.billing_status ?? ""))
    return { effectivePlan: "free", blocked: true, reason: "billing_stopped" };
  const until = profile.paid_access_until ? Date.parse(profile.paid_access_until) : Number.NaN;
  if (!Number.isFinite(until))
    return { effectivePlan: "free", blocked: true, reason: "payment_unverified" };
  if (nowMs >= until)
    return { effectivePlan: "free", blocked: true, reason: "paid_period_ended" };
  return { effectivePlan: plan, blocked: false, reason: "none" };
}
export function billingEnforcementEnabled(env: Record<string, string | undefined> = process.env) {
  return env.GARCILOGA_BILLING_PERIOD_ENFORCEMENT === "1";
}
/** Ignore the first item when selecting a base period: add-ons can have different cycles. */
export function baseSubscriptionPeriodEnd(
  items: Array<{ price: { id: string }; current_period_end?: number | null }>,
  basePriceIds: readonly string[],
): string | null {
  const baseItems = items.filter(item => basePriceIds.includes(item.price.id));
  if (baseItems.length !== 1) return null;
  const end = baseItems[0].current_period_end;
  if (!Number.isSafeInteger(end) || Number(end) <= 0) return null;
  return new Date(Number(end) * 1000).toISOString();
}
