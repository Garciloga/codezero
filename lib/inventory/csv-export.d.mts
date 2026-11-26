export type ExportKind = "products" | "movements" | "purchases";
export type ExportFilters = {
  kind: ExportKind;
  scope: "operations";
  locationId: string | null;
  categoryId: string | null;
  from: string | null;
  to: string | null;
};
export type ExportRow = Record<string, string | number | boolean | null | undefined>;
export type ExportMeta = {
  kind: ExportKind;
  file_name?: string;
  file_hash?: string;
  generated_at?: string;
  filters?: Partial<ExportFilters>;
};
export const EXPORT_KINDS: readonly ExportKind[];
export const MAX_EXPORT_ROWS: number;
export const MAX_EXPORT_RANGE_DAYS: number;
export function validateExportFilters(input: unknown): ExportFilters;
export function exportFileName(kind: ExportKind, date?: Date): string;
export function buildInventoryCsv(kind: ExportKind, rows: readonly ExportRow[], options?: { includeCosts?: boolean }): string;
export function sha256Hex(text: string): Promise<string>;
export function verifyExportHash(csvText: string, expectedHash: string): Promise<boolean>;
export function inventoryExportPdfBlocks(
  meta: ExportMeta,
  rows: readonly ExportRow[],
  options?: { includeCosts?: boolean },
): { text: string; size?: number; bold?: boolean; gap?: number }[];
