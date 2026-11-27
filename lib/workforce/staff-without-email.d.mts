export type StaffImportRow = { employeeNumber: string; displayName: string; branchCode?: string; department?: string; hiredOn?: string };
export const MAX_IMPORT_ROWS: number;
export function parseStaffCsv(text: string): { rows: StaffImportRow[]; errors: { line: number; error: string }[] };
export function isAcceptablePin(pin: unknown): boolean;
export function staffErrorCode(message: unknown): string;
export const STAFF_MESSAGES: Record<string, string>;
export function staffMessage(code: unknown): string;
