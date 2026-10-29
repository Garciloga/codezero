import type { ConsentRecord, OrganizationOwned, Revisioned } from "./contracts";

export interface PrivateKnowledgeDraft extends OrganizationOwned, Revisioned {
  readonly id: string;
  readonly title: string;
  readonly visibility: "team" | "organization" | "restricted";
  readonly allowedTeamIds: readonly string[];
  readonly checkedByModeratorId: string | null;
}

export interface PartnerTrainingOfferDraft extends Revisioned {
  readonly id: string;
  readonly partnerId: string;
  readonly courseIds: readonly string[];
  readonly approvedForPublicCatalog: false;
  readonly priceId: null; // no Stripe creation from scaffolds
}

export interface ScopedIntegrationDraft extends OrganizationOwned {
  readonly id: string;
  readonly provider: string;
  readonly enabled: false;
  readonly approvedScopes: readonly string[];
  readonly webhookSecretReference: string | null; // never store a secret in source control
}

export interface InternalMobilityDraft extends OrganizationOwned {
  readonly id: string;
  readonly positionId: string;
  readonly learningPlanIds: readonly string[];
  readonly isExternalJob: false; // this is NOT Block 6
  readonly employeeConsent: ConsentRecord | null;
}

export interface SafeBatchImportDraft extends OrganizationOwned {
  readonly importId: string;
  readonly kind: "employees" | "courses" | "skills";
  readonly previewValidatedAt: string | null;
  readonly approvedBy: string | null;
  readonly idempotencyKey: string;
}

export const EXPANSION_FOUNDATION_RELEASED = false as boolean;
