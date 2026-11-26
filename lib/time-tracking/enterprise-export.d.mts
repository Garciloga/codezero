export const MAX_EXPORT_ROWS: number;
export function attendanceXlsx(rows: unknown[][], options?: { dateColumns?: number[] }): Buffer;
export type AttendancePdfBrand = { organizationName: string; logo?: Buffer };
export type AttendancePdfOptions = { brand?: AttendancePdfBrand; signoffs?: string[] };
export function attendanceDetailPdf(rows: unknown[][], title?: string, details?: string[], options?: AttendancePdfOptions): Promise<Buffer>;
export function attendanceExportDigest(bytes: Uint8Array): string;
