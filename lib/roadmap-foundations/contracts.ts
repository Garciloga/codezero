/**
 * Garciloga roadmap foundations — CONTRACTS ONLY.
 *
 * No database, payment, network or authorization integration lives here.
 * In particular, a type or client-side check cannot grant permission.
 */
export type BlockId = 1 | 2 | 3 | 4 | 5 | 6;
export type Locale = "es" | "en" | "pt" | "fr";
export type FoundationState = "planned" | "scaffolded";
export type ActorRole = "owner" | "admin" | "manager" | "supervisor" | "employee" | "individual";

export interface FoundationWorkItem {
  readonly id: string;
  readonly block: BlockId;
  readonly name: string;
  readonly state: FoundationState;
  readonly implementationRequired: true;
  readonly securityGate: string;
  readonly dependencies: readonly string[];
}

export interface OrganizationOwned {
  readonly organizationId: string;
  readonly createdBy: string;
  readonly createdAt: string; // ISO 8601 UTC; server-generated at persistence time
}

export interface Revisioned {
  readonly revision: number;
  readonly status: "draft" | "in_review" | "approved" | "retired";
}

export interface EvidenceReference {
  readonly evidenceId: string;
  readonly ownerUserId: string;
  readonly organizationId: string | null;
  readonly kind: "submission" | "assessment" | "project" | "credential";
  readonly verifiedBy: string | null;
  readonly verifiedAt: string | null;
}

export type ConsentRecord = {
  readonly userId: string;
  readonly purpose: string;
  readonly grantedAt: string | null;
  readonly revokedAt: string | null;
  readonly policyVersion: string;
};

/** Compare verified, nonblank identifiers; the server still must enforce RLS. */
export function sameTenant(expectedOrganizationId: string, resourceOrganizationId: string): boolean {
  return expectedOrganizationId.trim().length > 0 &&
    resourceOrganizationId.trim().length > 0 &&
    expectedOrganizationId === resourceOrganizationId;
}

/** Consent must be purpose-bound, current, and explicitly non-revoked. */
export function hasActiveConsent(consent: ConsentRecord | null, purpose: string): boolean {
  return Boolean(consent && consent.purpose === purpose && consent.grantedAt &&
    !consent.revokedAt && consent.policyVersion.trim());
}
