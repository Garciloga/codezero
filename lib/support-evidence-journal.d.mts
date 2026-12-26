export interface SupportEvidenceJournalEntry {
  ownerId: string;
  evidenceId: string;
  sha256: string;
  storagePath: string;
}
export interface SupportEvidenceJournalRow {
  owner_id: string;
  evidence_id: string;
  storage_path: string;
  sha256: string;
  created_at: string;
}
export interface SupportEvidenceReview {
  scanned: number;
  linked: number;
  gracePeriod: number;
  reviewUnlinked: number;
  pathsForManualReview: readonly string[];
}
export const SUPPORT_EVIDENCE_GRACE_HOURS: number;
export const SUPPORT_EVIDENCE_REVIEW_LIMIT: number;
export function prepareSupportEvidenceJournal(
  ownerId: string, evidenceId: string, sha256: string
): Readonly<SupportEvidenceJournalEntry>;
export function reviewSupportEvidenceJournal(
  rows: readonly SupportEvidenceJournalRow[],
  referencedPaths: readonly string[],
  asOf: string
): Readonly<SupportEvidenceReview>;
