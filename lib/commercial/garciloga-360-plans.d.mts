export type PlanKey = "personal_free" | "personal_aprende" | "personal_profesional" | "empresa_free" | "core" | "workforce" | "growth" | "complete";
export type PlanDef = Readonly<{ audience: "personal" | "company"; label: string; inherits: PlanKey | null; entitlements: readonly string[]; reviewModes: readonly string[]; included360CyclesPerYear?: number }>;
export declare const PLAN_CATALOG_STATUS: "draft_not_billable";
export declare const PLANS: Readonly<Record<PlanKey, PlanDef>>;
export declare const PROPOSED_PRICES_MXN: Readonly<Record<string, unknown>>;
export declare const COMPANY_PAID_MIN_SEATS: number;
export declare function resolvePlan(key: string): Readonly<{ key: string; audience: "personal" | "company"; label: string; entitlements: readonly string[]; reviewModes: readonly string[]; included360CyclesPerYear: number }>;
export declare function accessDecision(input: { planKey: string; contractStatus?: string | null; seatStatus?: string | null; role?: string | null; connectionError?: boolean }): Readonly<{ planKey: string; reason: string; entitlements: readonly string[]; tools: readonly string[]; premium: boolean; reviewModes?: readonly string[] }>;
export declare function decide360Cycle(input: { planKey: string; evaluatedPeople: number; licensedSeats?: number; includedCyclesUsedThisYear?: number; variant?: "self_service" | "managed_standard" }): Readonly<{ charge: boolean; source: "included_in_plan" | "group_package"; planKey: string; remainingIncludedAfter?: number; quote?: Readonly<{ packageKey: string; packageName: string; priceCents: number; currency: "MXN"; variant: string }>; status: string }>;
