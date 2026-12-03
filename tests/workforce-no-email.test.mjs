import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { isAcceptablePin, parseStaffCsv, staffErrorCode, staffMessage } from '../lib/workforce/staff-without-email.mjs';

test('CSV parsing: headers in Spanish, semicolons, quotes and per-line errors', () => {
  const ok = parseStaffCsv('﻿Número;Nombre;Sucursal;Departamento;Fecha de ingreso\nOP-1;"Ruiz; Ana";NTE;Almacén;2026-11-01\nOP-2;Luis;;;\n');
  assert.deepEqual(ok.errors, []);
  assert.deepEqual(ok.rows[0], { employeeNumber: 'OP-1', displayName: 'Ruiz; Ana', branchCode: 'NTE', department: 'Almacén', hiredOn: '2026-11-01' });
  const bad = parseStaffCsv('numero,nombre\nOP 1,Ana\nOP-2,A\nOP-3,Eva\nOP-3,Otra\n');
  assert.deepEqual(bad.errors.map(e => [e.line, e.error]), [[2, 'INVALID_EMPLOYEE_NUMBER'], [3, 'INVALID_NAME'], [5, 'DUPLICATE_IN_FILE']]);
  assert.equal(parseStaffCsv('correo,telefono\na,b').errors[0].error, 'MISSING_COLUMNS');
  assert.equal(parseStaffCsv('numero,nombre\n' + 'X,Nombre\n'.repeat(1001)).errors[0].error, 'TOO_MANY_ROWS');
});

test('PIN rules match the database', () => {
  for (const p of ['482913', '907153']) assert.equal(isAcceptablePin(p), true);
  for (const p of ['111111', '123456', '654321', '12345', '1234567', 'abcdef', 482913]) assert.equal(isAcceptablePin(p), false);
});

test('errors keep their detail and map to messages', () => {
  assert.equal(staffErrorCode('ERROR: UNKNOWN_BRANCH:SUR'), 'UNKNOWN_BRANCH:SUR');
  assert.match(staffMessage('UNKNOWN_BRANCH:SUR'), /sucursal/);
  assert.equal(staffErrorCode('boom'), 'FAILED');
  assert.match(staffMessage('KIOSK_PIN_LOCKED'), /15 minutos/);
});

test('kiosk identification stays server-side and the normal punch path is unchanged', () => {
  const route = readFileSync(new URL('../app/api/v1/punches/route.ts', import.meta.url), 'utf8');
  assert.match(route, /if \(!a\.isManager\) return json\(\{ error: "FORBIDDEN" \}, 403\)/);
  assert.match(route, /rpc\("tt_verify_kiosk_pin", \{ p_org: a\.org, p_operator: a\.userId/);
  assert.match(route, /if \(kiosk && !kioskIdentified && \(!isUuid\(body\.employeeId\) \|\| !\(await canAccessEmployeeAttendance\(a, body\.employeeId\)\)\)\)/);
  assert.match(route, /identifiedWithPin: kioskIdentified/);
  const admin = readFileSync(new URL('../app/api/v1/workforce/staff-without-email/route.ts', import.meta.url), 'utf8');
  assert.match(admin, /need: "admin"/);
  const pad = readFileSync(new URL('../app/asistencia/quiosco/kiosk-pad.tsx', import.meta.url), 'utf8');
  assert.match(pad, /setPin\(""\); setNumber\(""\)/);
});
