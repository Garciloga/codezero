/**
 * DRAFT COMMERCIAL PROPOSAL ONLY — no Stripe prices, entitlements or checkout.
 * Evaluations 360 are contracted by WHOLE TEAM CYCLE, never individual surveys.
 * The minimum team to start a cycle is 12 evaluated employees.
 */
export const REVIEW_360_COMMERCIAL_STATUS = "draft_not_billable";
export const REVIEW_360_MIN_EVALUATED = 12;
export const REVIEW_360_CYCLE_PACKAGES = Object.freeze([
  Object.freeze({ key: "team", name: "Team 12", capacity: 12, selfServiceCents: 299000, managedCents: 479000 }),
  Object.freeze({ key: "business", name: "Business 21", capacity: 21, selfServiceCents: 479000, managedCents: 629000 }),
  Object.freeze({ key: "corporate", name: "Corporate 45", capacity: 45, selfServiceCents: 899000, managedCents: 1199000 }),
  Object.freeze({ key: "enterprise", name: "Enterprise 100", capacity: 100, selfServiceCents: 1599000, managedCents: 2299000 }),
]);

/**
 * Quote one complete group cycle. Does not process payments, authorize access,
 * check included cycles in Growth/Complete, or create participant records.
 * 101+ people require separate group cycles / custom group quotation; never
 * auto-charge per individual or allocate fewer than 12 to a new cycle.
 */
export function quote360GroupCycle(evaluatedPeople, variant = "self_service") {
  if (!Number.isSafeInteger(evaluatedPeople) || evaluatedPeople < REVIEW_360_MIN_EVALUATED)
    throw new RangeError("360_GROUP_MIN_12");
  if (evaluatedPeople > 100) throw new RangeError("360_GROUP_OVER_100_REQUIRES_MULTIPLE_CYCLES");
  if (!["self_service", "managed_standard"].includes(variant))
    throw new RangeError("360_GROUP_VARIANT_UNKNOWN");
  const pkg = REVIEW_360_CYCLE_PACKAGES.find((p) => evaluatedPeople <= p.capacity);
  if (!pkg) throw new RangeError("360_GROUP_PACKAGE_NOT_FOUND");
  return Object.freeze({
    status: REVIEW_360_COMMERCIAL_STATUS,
    packageKey: pkg.key,
    packageName: pkg.name,
    minEvaluated: REVIEW_360_MIN_EVALUATED,
    maxEvaluated: pkg.capacity,
    evaluatedPeople,
    variant,
    currency: "MXN",
    priceCents: variant === "managed_standard" ? pkg.managedCents : pkg.selfServiceCents,
    perGroupCycle: true,
    includesTax: false,
    grantsEntitlements: false,
    requiresOwnerApproval: true,
  });
}

/** Group 360 cycles included per year by plan. Mirrors DB constraint on perf_360_cycle_credits. */
export const REVIEW_360_INCLUDED_CYCLES_PER_YEAR = Object.freeze({ free: 0, core: 0, workforce: 0, growth: 1, complete: 2 });

/**
 * Whether an organization may START a 360 group cycle now. Never per person:
 * requires >=12 seated evaluated people and an available credit whose capacity covers them.
 */
export function can360GroupCycleStart({ evaluatedWithSeat, availableCreditCapacities = [] }) {
  if (!Number.isSafeInteger(evaluatedWithSeat) || evaluatedWithSeat < REVIEW_360_MIN_EVALUATED)
    return Object.freeze({ allowed: false, reason: "360_GROUP_MIN_12" });
  if (evaluatedWithSeat > 100) return Object.freeze({ allowed: false, reason: "360_GROUP_OVER_100_REQUIRES_MULTIPLE_CYCLES" });
  const fit = availableCreditCapacities.filter((c) => c >= evaluatedWithSeat).sort((a, b) => a - b)[0];
  if (fit === undefined) return Object.freeze({ allowed: false, reason: "360_GROUP_CREDIT_REQUIRED" });
  return Object.freeze({ allowed: true, reason: null, creditCapacity: fit });
}

/** Live catalog bundles that include 360 group cycles (owner-delegated decision 2026-11-19). Mirrors perf_360_issue_included_credits. */
export const REVIEW_360_INCLUDED_BY_LIVE_BUNDLE = Object.freeze({ complete: 2, people_growth: 1 });
