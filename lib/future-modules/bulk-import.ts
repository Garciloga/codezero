import { blocked, ok, validId, type DomainResult } from './shared';

export interface StaffImportRow {
  readonly externalEmployeeId: string;
  readonly email: string;
  readonly teamCode: string;
  readonly positionKey: string;
}
export interface StaffPreviewRow extends StaffImportRow {
  readonly index: number;
}
export interface StaffImportIssue {
  readonly index: number;
  readonly column: keyof StaffImportRow;
  readonly code: 'MISSING' | 'INVALID' | 'DUPLICATE' | 'FORMULA_RISK';
}
export interface StaffImportPreview {
  readonly organizationId: string;
  readonly accepted: readonly StaffPreviewRow[];
  readonly errors: readonly StaffImportIssue[];
  readonly writeEnabled: false;
  readonly requiresAdminApproval: true;
}

const emailPattern = /^[A-Z0-9.!#$%&'*+/=?^_\x60{|}~-]+@[A-Z0-9](?:[A-Z0-9-]*[A-Z0-9])?(?:\.[A-Z0-9](?:[A-Z0-9-]*[A-Z0-9])?)+$/i;
function checkCells(row: StaffImportRow, index: number): StaffImportIssue[] {
  const fields = ['externalEmployeeId', 'email', 'teamCode', 'positionKey'] as const;
  const errors: StaffImportIssue[] = [];
  for (const col of fields) {
    const value = row?.[col];
    if (typeof value !== 'string' || !value.trim()) {
      errors.push({ index, column: col, code: 'MISSING' });
      continue;
    }
    // Do not silently strip invisible delimiters or spreadsheet formulas.
    if (/^[=+@-]/.test(value.trim()) || /[\r\n\t\0\u200B-\u200D\uFEFF]/.test(value)) {
      errors.push({ index, column: col, code: 'FORMULA_RISK' });
      continue;
    }
    if (value.length > 254 || (col === 'email' ? !emailPattern.test(value.trim()) :
      !validId(value.trim()))) errors.push({ index, column: col, code: 'INVALID' });
  }
  return errors;
}

/**
 * Preview only — no DB calls, no invites, no upsert, no role grants.
 * Accepted rows require a later authenticated, scoped, transactional writer.
 * Raw PII is never logged by this module; caller must limit retention.
 */
export function previewStaffImport(input: {
  readonly organizationId: string;
  readonly rows: readonly StaffImportRow[];
}): DomainResult<StaffImportPreview> {
  if (!input || !validId(input.organizationId) || !Array.isArray(input.rows) ||
      input.rows.length < 1 || input.rows.length > 5000) return blocked('INVALID_INPUT');
  const seenEmail = new Set<string>();
  const seenExternal = new Set<string>();
  const accepted: StaffPreviewRow[] = [];
  const errors: StaffImportIssue[] = [];
  input.rows.forEach((row, index) => {
    const problems = checkCells(row, index);
    const email = typeof row?.email === 'string' ? row.email.trim().toLowerCase() : '';
    const external = typeof row?.externalEmployeeId === 'string' ? row.externalEmployeeId.trim() : '';
    if (email && seenEmail.has(email)) problems.push({ index, column: 'email', code: 'DUPLICATE' });
    if (external && seenExternal.has(external)) problems.push({ index, column: 'externalEmployeeId', code: 'DUPLICATE' });
    // Reserve identifiers even in invalid rows, never favor a later duplicate.
    if (email) seenEmail.add(email);
    if (external) seenExternal.add(external);
    if (problems.length) { errors.push(...problems); return; }
    accepted.push({ index, externalEmployeeId: external, email,
      teamCode: row.teamCode.trim(), positionKey: row.positionKey.trim() });
  });
  return ok({ organizationId: input.organizationId, accepted, errors,
    writeEnabled: false, requiresAdminApproval: true });
}
