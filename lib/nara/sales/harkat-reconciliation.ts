/**
 * Nara Sales phase 2: deterministic, read-only Apollo-to-Harkat reconciliation.
 * Inputs must be owner-authorized, workspace-scoped snapshots. The caller is
 * responsible for reading them securely; this module never reads or writes data.
 */
export type ProspectCandidate = Readonly<{
  workspaceId: string;
  sourceRef: string;
  companyName: string;
  contactEmail: string | null;
}>;
export type HarkatAccountSnapshot = Readonly<{
  workspaceId: string;
  id: string;
  name: string;
  stage: "lead" | "contacted" | "demo" | "proposal" | "won" | "lost";
  contactEmails: readonly string[];
}>;
export type ApolloAccountLink = Readonly<{
  workspaceId: string;
  sourceRef: string;
  accountId: string;
}>;
export type SalesSuppression = Readonly<{
  workspaceId: string;
  sourceRef?: string;
  contactEmail?: string;
}>;
export type ReviewDisposition =
  | "invalid_candidate" | "duplicate_in_batch" | "suppressed"
  | "missing_usable_email" | "linked_existing" | "link_conflict"
  | "existing_customer" | "existing_account" | "ambiguous_contact"
  | "company_review" | "new_prospect_review";
export type ReviewDecision = Readonly<{
  sourceRef: string;
  disposition: ReviewDisposition;
  accountIds: readonly string[];
}>;

const fold = (s: string): string => s.normalize("NFD")
  .replace(/[\u0300-\u036f]/g, "")
  .trim().replace(/\s+/g, " ").toLowerCase();
const email = (s: string | null | undefined): string => (s ?? "").trim().toLowerCase();
const validEmail = (s: string): boolean =>
  s.length <= 254 && /^[^\s@]{1,64}@[^\s@]{1,190}\.[a-z]{2,}$/i.test(s);
const validRef = (s: string): boolean => /^[a-z0-9_-]{1,128}$/i.test(s);

/**
 * Pure preview only: never enrolls contacts, merges records or mutates Harkat.
 * An email syntax check is NOT a verification of a mailbox's deliverability.
 * A company-name match alone requires review, never automatic CRM coalescence.
 * Cross-workspace records are ignored to prevent tenant discovery/leakage.
 */
export function reconcileApolloToHarkat(input: Readonly<{
  workspaceId: string;
  candidates: readonly ProspectCandidate[];
  accounts: readonly HarkatAccountSnapshot[];
  links: readonly ApolloAccountLink[];
  suppressions: readonly SalesSuppression[];
}>): readonly ReviewDecision[] {
  if (!input.workspaceId.trim()) throw new Error("NARA_SALES_WORKSPACE_REQUIRED");
  if (input.candidates.length > 100) throw new Error("NARA_SALES_PREVIEW_LIMIT");
  const accounts = input.accounts.filter(a => a.workspaceId === input.workspaceId);
  const links = input.links.filter(l => l.workspaceId === input.workspaceId);
  const suppressions = input.suppressions.filter(s => s.workspaceId === input.workspaceId);
  const suppressedRefs = new Set(suppressions.map(s => s.sourceRef).filter((s): s is string => !!s));
  const suppressedEmails = new Set(suppressions.map(s => email(s.contactEmail)).filter(Boolean));
  const seenRefs = new Set<string>();
  const seenEmails = new Set<string>();
  return input.candidates.map(c => {
    const decision = (disposition: ReviewDisposition, accountIds: readonly string[] = []): ReviewDecision =>
      ({sourceRef: validRef(c.sourceRef) ? c.sourceRef : "", disposition, accountIds});
    if (c.workspaceId !== input.workspaceId || !validRef(c.sourceRef) ||
        c.companyName.trim().length < 2 || c.companyName.trim().length > 160)
      return decision("invalid_candidate");
    if (seenRefs.has(c.sourceRef)) return decision("duplicate_in_batch");
    seenRefs.add(c.sourceRef);
    const e = email(c.contactEmail);
    if (suppressedRefs.has(c.sourceRef) || (e && suppressedEmails.has(e)))
      return decision("suppressed");
    if (!validEmail(e)) return decision("missing_usable_email");
    if (seenEmails.has(e)) return decision("duplicate_in_batch");
    seenEmails.add(e);
    const existingLink = links.filter(l => l.sourceRef === c.sourceRef);
    if (existingLink.length > 1 ||
        (existingLink.length === 1 && !accounts.some(a => a.id === existingLink[0].accountId)))
      return decision("link_conflict");
    if (existingLink.length === 1) return decision("linked_existing", [existingLink[0].accountId]);
    const byEmail = accounts.filter(a => a.contactEmails.some(x => email(x) === e));
    if (byEmail.length > 1) return decision("ambiguous_contact", byEmail.map(a => a.id));
    if (byEmail.length === 1)
      return decision(byEmail[0].stage === "won" ? "existing_customer" : "existing_account", [byEmail[0].id]);
    const byCompany = accounts.filter(a => fold(a.name) === fold(c.companyName));
    if (byCompany.length) return decision("company_review", byCompany.map(a => a.id));
    return decision("new_prospect_review");
  });
}
