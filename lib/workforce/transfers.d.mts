export const MAX_TRANSFER_BATCH: number;
export function validTransferRequest(body: Record<string, unknown>):
  | { ok: true; employeeIds: string[]; toBranchId: string | null; toDepartmentId: string | null; kind: 'PERMANENT' | 'TEMPORARY'; effectiveOn: string; endsOn: string | null; reason: string }
  | { ok: false; error: string };
export function transferErrorCode(message: unknown): string;
export const TRANSFER_MESSAGES: Record<string, string>;
