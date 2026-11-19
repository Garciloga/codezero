export declare const REVIEW_360_COMMERCIAL_STATUS: "draft_not_billable";
export declare const REVIEW_360_MIN_EVALUATED: 12;
export type Review360PackageKey = "team" | "business" | "corporate" | "enterprise";
export declare const REVIEW_360_CYCLE_PACKAGES: readonly Readonly<{
  key: Review360PackageKey; name: string; capacity: number; selfServiceCents: number; managedCents: number;
}>[];
export declare function quote360GroupCycle(evaluatedPeople: number, variant?: "self_service" | "managed_standard"): Readonly<{
  status: "draft_not_billable"; packageKey: Review360PackageKey; packageName: string; minEvaluated: number;
  maxEvaluated: number; evaluatedPeople: number; variant: string; currency: "MXN"; priceCents: number;
  perGroupCycle: true; includesTax: false; grantsEntitlements: false; requiresOwnerApproval: true;
}>;
export declare const REVIEW_360_INCLUDED_CYCLES_PER_YEAR: Readonly<Record<"free" | "core" | "workforce" | "growth" | "complete", number>>;
export declare function can360GroupCycleStart(input: {
  evaluatedWithSeat: number; availableCreditCapacities?: number[];
}): Readonly<{ allowed: boolean; reason: string | null; creditCapacity?: number }>;
export declare const REVIEW_360_INCLUDED_BY_LIVE_BUNDLE: Readonly<{ complete: 2; people_growth: 1 }>;
