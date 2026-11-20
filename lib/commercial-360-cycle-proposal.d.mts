export declare const REVIEW_360_COMMERCIAL_STATUS: "draft_not_billable";
export declare const REVIEW_360_MIN_EVALUATED: 12;
export declare const REVIEW_360_CYCLE_PACKAGES: ReadonlyArray<Readonly<{ key: string; name: string; capacity: number; selfServiceCents: number; managedCents: number }>>;
export declare function quote360GroupCycle(evaluatedPeople: number, variant?: "self_service" | "managed_standard"): Readonly<{
  status: string; packageKey: string; packageName: string; minEvaluated: number; maxEvaluated: number; evaluatedPeople: number;
  variant: string; currency: "MXN"; priceCents: number; perGroupCycle: true; includesTax: false; grantsEntitlements: false; requiresOwnerApproval: true }>;
