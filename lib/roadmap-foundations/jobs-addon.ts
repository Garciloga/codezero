/**
 * BLOCK 6 — future OPTIONAL external-vacancy add-on. Policy design only.
 * Do not import from public navigation, search, alerts, API routes or checkout.
 * Exposing a link is not the same as authorizing server-side access.
 */
export const EXTERNAL_JOBS_ADDON_RELEASED = false as boolean;
export const INDIVIDUAL_PRO_DISCOUNT_BPS = 2000 as const;

export interface VerifiedJobsEntitlement {
  readonly source: "trusted_server"; // not accepted from a browser request
  readonly actorUserId: string;
  readonly accountType: "individual" | "organization";
  readonly organizationId: string | null;
  readonly organizationAddonActive: boolean;
  readonly userAddonActive: boolean;
  readonly activeIndividualPro: boolean;
  readonly employeeAccessApproved: boolean;
}

export interface ExternalVacancyDraft {
  readonly sourceId: string;
  readonly sourceUrl: string;
  readonly externalId: string;
  readonly title: string;
  readonly employerName: string;
  readonly requirements: readonly string[];
  readonly employmentMode: "remote" | "hybrid" | "onsite" | "not_specified";
  readonly publishedAt: string | null;
  readonly lastVerifiedAt: string | null;
  readonly expired: boolean;
}

/** Always deny access until a separate, fully verified release is approved. */
export function mayAccessExternalVacancies(
  entitlement: VerifiedJobsEntitlement | null
): boolean {
  if (!EXTERNAL_JOBS_ADDON_RELEASED || !entitlement || entitlement.source !== "trusted_server") {
    return false;
  }
  if (entitlement.accountType === "organization") {
    return Boolean(entitlement.organizationId &&
      entitlement.organizationAddonActive && entitlement.employeeAccessApproved);
  }
  return entitlement.organizationId === null && entitlement.userAddonActive;
}

/**
 * Quote-eligibility DRAFT only. 20% applies to the future add-on alone,
 * never to Pro, other products, or B2B. Requires server-verified status.
 * Not connected to Stripe; no charge, tax, Price ID or billing change.
 */
export function individualProAddonDiscountBps(
  entitlement: VerifiedJobsEntitlement | null
): number {
  if (!entitlement || entitlement.source !== "trusted_server") return 0;
  return entitlement.accountType === "individual" &&
    entitlement.organizationId === null && entitlement.activeIndividualPro
    ? INDIVIDUAL_PRO_DISCOUNT_BPS : 0;
}
