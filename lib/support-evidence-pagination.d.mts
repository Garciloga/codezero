export interface SupportEvidenceCursor {
  readonly snapshot: number | null;
  readonly after: number;
}
export interface SupportEvidenceScanRow {
  scan_id: number;
  owner_id: string;
  evidence_id: string;
  storage_path: string;
  sha256: string;
  created_at: string;
}
export interface SupportEvidencePage {
  readonly page: ReadonlyArray<SupportEvidenceScanRow>;
  readonly hasMore: boolean;
  readonly nextCursor: string | null;
}
export const SUPPORT_EVIDENCE_PAGE_SIZE: number;
export function parseSupportEvidenceCursor(raw: string | null | undefined): Readonly<SupportEvidenceCursor>;
export function planSupportEvidencePage(
  rows: SupportEvidenceScanRow[], snapshot: number, after?: number
): Readonly<SupportEvidencePage>;
