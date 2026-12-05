/**
 * Service 360° commercial evaluation. Prices are NOT defined here: they come
 * from the existing commercial catalog and Stripe. This module only decides
 * access from an entitlement snapshot (modules, seats, limits, suspension) so
 * the admin panel and server actions share one rule. Owner access follows the
 * existing platform-owner policy and is passed in by the caller.
 */
export const SERVICE360_MODULES = ["inbox", "whatsapp", "email", "voice", "web_chat", "omnichannel_api", "nara", "analytics", "quality", "workforce"] as const;
export type Service360Module = (typeof SERVICE360_MODULES)[number];

export type Service360License = {
  status: "active" | "trialing" | "past_due" | "suspended" | "canceled";
  modules: Service360Module[];
  seats: number;
  assignedSeats: number;
  limits: Partial<Record<"monthly_conversations" | "voice_minutes" | "whatsapp_conversations" | "storage_mb", number>>;
  usage: Partial<Record<"monthly_conversations" | "voice_minutes" | "whatsapp_conversations" | "storage_mb", number>>;
};

export type AccessDecision = { allowed: true } | { allowed: false; reason: "suspended" | "module_not_included" | "no_seat" | "limit_reached" | "no_license" };

export function decideModuleAccess(license: Service360License | null, module: Service360Module, options: { platformOwner?: boolean; hasSeat?: boolean } = {}): AccessDecision {
  if (options.platformOwner) return { allowed: true };
  if (!license) return { allowed: false, reason: "no_license" };
  if (license.status === "suspended" || license.status === "canceled") return { allowed: false, reason: "suspended" };
  if (!license.modules.includes(module)) return { allowed: false, reason: "module_not_included" };
  if (options.hasSeat === false) return { allowed: false, reason: "no_seat" };
  return { allowed: true };
}

/** Consumption check before an action that uses a metered resource. Unknown limit = not metered. */
export function checkConsumption(license: Service360License, metric: keyof Service360License["limits"], amount = 1) {
  const limit = license.limits[metric];
  if (limit === undefined) return { allowed: true as const, remaining: null };
  const used = license.usage[metric] ?? 0;
  return used + amount <= limit ? { allowed: true as const, remaining: limit - used - amount } : { allowed: false as const, remaining: Math.max(0, limit - used) };
}

export function canAssignSeat(license: Service360License) {
  return license.status !== "suspended" && license.status !== "canceled" && license.assignedSeats < license.seats;
}

/** Summary for the license panel; warns at 80 % of any limit. */
export function licenseSummary(license: Service360License) {
  const warnings = Object.entries(license.limits).filter(([metric, limit]) => limit! > 0 && (license.usage[metric as keyof Service360License["usage"]] ?? 0) / limit! >= 0.8).map(([metric]) => metric);
  return { seatsFree: Math.max(0, license.seats - license.assignedSeats), warnings, past_due: license.status === "past_due" };
}
