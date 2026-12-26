/** Additive proposal over foundation 1.0.0; adoption by fronts 01/12 is required. */
export const HIRING_CONTRACT = "talent.hiring.v1" as const;
export const OFFER_ACTIONS = [
  "revise",
  "review",
  "authorize",
  "publish",
  "accept",
  "decline",
  "withdraw",
  "expire",
] as const;
export type OfferAction = (typeof OFFER_ACTIONS)[number];
export interface OfferTerms {
  salary_cents: number;
  currency: string;
  start_date: string;
  expires_at: string;
  conditions: string;
  legal_version: string;
}
export interface OfferCommand {
  offerId: string;
  applicationId: string;
  requestId: string;
  expectedVersion: number;
  termsVersion: number;
  action: OfferAction;
  reason: string;
  terms?: OfferTerms;
}
export function uuid(value: unknown): string {
  if (
    typeof value !== "string" ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
      value,
    )
  )
    throw Error("TALENT_INVALID_INPUT");
  return value;
}
export function reason(value: unknown): string {
  if (typeof value !== "string" || !value.trim() || value.length > 4000)
    throw Error("TALENT_INVALID_INPUT");
  return value.trim();
}
export function validateTerms(value: unknown): OfferTerms {
  const t = value as OfferTerms;
  if (
    !t ||
    !Number.isSafeInteger(t.salary_cents) ||
    t.salary_cents < 0 ||
    !/^[A-Z]{3}$/.test(t.currency) ||
    !/^\d{4}-\d{2}-\d{2}$/.test(t.start_date) ||
    !Number.isFinite(Date.parse(t.start_date)) ||
    !Number.isFinite(Date.parse(t.expires_at)) ||
    !/T.*(?:Z|[+-]\d{2}:\d{2})$/.test(t.expires_at) ||
    typeof t.conditions !== "string" ||
    t.conditions.length > 12000 ||
    typeof t.legal_version !== "string" ||
    !t.legal_version.trim() ||
    t.legal_version.length > 120
  )
    throw Error("TALENT_INVALID_INPUT");
  // Deliberate allowlist: no arbitrary JSON, private notes, or document copies.
  return {
    salary_cents: t.salary_cents,
    currency: t.currency,
    start_date: t.start_date,
    expires_at: t.expires_at,
    conditions: t.conditions,
    legal_version: t.legal_version,
  };
}
export function validateCommand(value: unknown): OfferCommand {
  const c = value as OfferCommand;
  if (
    !c ||
    !OFFER_ACTIONS.includes(c.action) ||
    !Number.isSafeInteger(c.expectedVersion) ||
    c.expectedVersion < 0 ||
    !Number.isSafeInteger(c.termsVersion) ||
    c.termsVersion < 0
  )
    throw Error("TALENT_INVALID_INPUT");
  return {
    offerId: uuid(c.offerId),
    applicationId: uuid(c.applicationId),
    requestId: uuid(c.requestId),
    action: c.action,
    expectedVersion: c.expectedVersion,
    termsVersion: c.termsVersion,
    reason: reason(c.reason),
    ...(c.action === "revise" ? { terms: validateTerms(c.terms) } : {}),
  };
}
export interface AcceptedOfferHandoff {
  schema: "talent.offer.accepted.v1";
  eventId: string;
  organizationId: string;
  applicationId: string;
  candidateId: string;
  vacancyId: string;
  offerId: string;
  termsVersion: number;
  acceptedAt: string;
}
/** Consumer must insert inbox(eventId UNIQUE) and its placement in the SAME transaction.
 * Ack only after commit. Never infer fees, create memberships, or send email here. */
export interface PlacementConsumer {
  consume(
    event: AcceptedOfferHandoff,
  ): Promise<{ eventId: string; placementId: string }>;
}
