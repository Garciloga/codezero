export const MAX_EXPORT_ROWS: number;
export function attendanceXlsx(rows: unknown[][], options?: { dateColumns?: number[] }): Buffer;
export function attendanceDetailPdf(rows: unknown[][], title?: string, details?: string[]): Promise<Buffer>;
export function attendanceExportDigest(bytes: Uint8Array): string;
