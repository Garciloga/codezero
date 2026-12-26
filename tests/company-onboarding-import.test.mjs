import test from 'node:test';
import assert from 'node:assert/strict';
import { previewTeamImport, importDate, IMPORT_ISSUE_LABELS, IMPORT_TEMPLATE_CSV } from '../lib/team-import.ts';
import { SEAT_HISTORY_ACTIONS, seatHistoryDetail, seatBreakdownRows } from '../lib/workforce/seat-history.mjs';

const ctx = { memberEmails: ['jefa@empresa.com'], pendingEmails: [], teams: ['Soporte'], managerEmails: ['jefa@empresa.com'], available: 10,
  formerEmails: ['vuelve@empresa.com'], branchCodes: ['NTE'], departments: ['Almacén'], linkedEmployeeNumbers: ['E-7'] };
const header = ['correo', 'nombre', 'número de empleado', 'sucursal', 'departamento', 'fecha de ingreso'];

test('bulk onboarding resolves employee number, branch, department and start date', () => {
  const p = previewTeamImport([header, ['ana@empresa.com', 'Ana', 'E-1', 'nte', 'almacen', '01/12/2026']], ctx);
  assert.deepEqual(p.issues, []);
  assert.deepEqual([p.rows[0].employee_number, p.rows[0].branch_code, p.rows[0].department, p.rows[0].hired_on], ['E-1', 'NTE', 'Almacén', '2026-12-01']);
});

test('former members are routed to rehire and assignment errors are explicit', () => {
  const p = previewTeamImport([header,
    ['vuelve@empresa.com', 'Regresa', '', '', '', ''],
    ['b@empresa.com', 'B', '', 'NTE', '', ''],
    ['c@empresa.com', 'C', 'E-7', '', '', ''],
    ['d@empresa.com', 'D', 'E-2', 'SUR', 'Ventas', '31/02/2026'],
    ['e@empresa.com', 'E', 'E-3', '', '', ''], ['f@empresa.com', 'F', 'E-3', '', '', '']], ctx);
  assert.deepEqual(p.skipped.map(s => s.reason), ['former_member']);
  assert.deepEqual(p.issues.map(i => i.code), ['EMPLOYEE_NUMBER_REQUIRED', 'EMPLOYEE_NUMBER_TAKEN', 'UNKNOWN_BRANCH', 'UNKNOWN_DEPARTMENT', 'INVALID_HIRED_ON', 'INVALID_EMPLOYEE_NUMBER']);
  for (const i of p.issues) assert.ok(IMPORT_ISSUE_LABELS[i.code], i.code);
  assert.equal(p.capacity.required, 1);
});

test('dates, template and seat history labels', () => {
  assert.equal(importDate('2026-02-29'), null);
  assert.equal(importDate('2028-02-29'), '2028-02-29');
  assert.match(IMPORT_TEMPLATE_CSV, /numero de empleado;sucursal;departamento;fecha de ingreso/);
  assert.equal(SEAT_HISTORY_ACTIONS.staff_without_email_imported.effect, 'ocupa');
  assert.equal(seatHistoryDetail('onboarding_assignment_applied', { mode: 'linked' }), 'vinculó una ficha existente');
  assert.deepEqual(seatBreakdownRows({ members: 3, withoutAccount: 2 }).map(r => r[1]), [3, 0, 0, 2]);
});
