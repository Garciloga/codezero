import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { TRANSFER_MESSAGES, transferErrorCode, validTransferRequest } from '../lib/workforce/transfers.mjs';

const id = n => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const base = { employeeIds: [id(1)], toBranchId: id(9), kind: 'PERMANENT', effectiveOn: '2026-12-01', reason: 'Apertura de sucursal' };

test('request validation', () => {
  assert.equal(validTransferRequest(base).ok, true);
  assert.equal(validTransferRequest({ ...base, employeeIds: [] }).error, 'INVALID_BATCH');
  assert.equal(validTransferRequest({ ...base, employeeIds: Array.from({ length: 101 }, (_, i) => id(i + 1)) }).error, 'INVALID_BATCH');
  assert.equal(validTransferRequest({ ...base, employeeIds: [id(1), id(1)] }).error, 'INVALID_BATCH');
  assert.equal(validTransferRequest({ ...base, toBranchId: null }).error, 'DESTINATION_REQUIRED');
  assert.equal(validTransferRequest({ ...base, kind: 'TEMPORARY' }).error, 'INVALID_END_DATE');
  assert.equal(validTransferRequest({ ...base, kind: 'TEMPORARY', endsOn: '2026-11-30' }).error, 'INVALID_END_DATE');
  assert.equal(validTransferRequest({ ...base, kind: 'TEMPORARY', endsOn: '2026-12-15' }).endsOn, '2026-12-15');
  assert.equal(validTransferRequest({ ...base, kind: 'PERMANENT', endsOn: '2026-12-15' }).endsOn, null);
  assert.equal(validTransferRequest({ ...base, reason: 'x' }).error, 'REASON_REQUIRED');
});

test('every database error has a message', () => {
  for (const c of ['TRANSFER_OPEN', 'SELF_APPROVAL_FORBIDDEN', 'SAME_ASSIGNMENT', 'COMMENT_REQUIRED', 'EMPLOYEE_INACTIVE'])
    assert.ok(TRANSFER_MESSAGES[transferErrorCode('ERROR: ' + c)], c);
  assert.equal(transferErrorCode('boom'), 'FAILED');
});

test('route: requests by owner/admin/manager, decisions by admins only', () => {
  const route = readFileSync(new URL('../app/api/v1/workforce/transfers/route.ts', import.meta.url), 'utf8');
  assert.match(route, /need: "admin", rate: \["tt-transfer-decide"/);
  assert.match(route, /\["owner", "admin", "manager"\]\.includes/);
  assert.match(route, /p_actor: a\.userId/);
  assert.doesNotMatch(route, /from\("tt_employees"\)\.update/);
});
