import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { previewTeamImport, importReady } from '../lib/team-import.ts';

const ctx = { memberEmails: [], pendingEmails: [], teams: ['Soporte'], managerEmails: [], available: 10 };
const sheet = rows => [['correo', 'nombre', 'rol', 'puesto'], ...rows];

test('ambiguous recipient and role columns fail before any rows are staged', () => {
  for (const header of [['correo', 'email'], ['correo', 'rol', 'role'], ['correo', 'Nombre completo', 'full_name']]) {
    const preview = previewTeamImport([header, ['a@x.com', 'learner', 'admin']], ctx);
    assert.deepEqual(preview.rows, []);
    assert.deepEqual(preview.issues, [{row:1,field:'file',code:'DUPLICATE_COLUMN'}]);
    assert.equal(importReady(preview), false);
  }
});

test('distinct supported columns and ignored spreadsheet notes remain supported', () => {
  const preview=previewTeamImport([['correo','rol','notas','comentarios'],['a@x.com','learner','nota','otra']],ctx);
  assert.equal(importReady(preview),true);
  assert.equal(preview.rows[0].role,'learner');
});

test('5.5 invisible and control characters in names or titles are refused', () => {
  const r = previewTeamImport(sheet([['a@x.com', 'Ana‮López', '', ''], ['b@x.com', 'Bea', '', 'Analista\u0007'], ['c@x.com', 'Caro', '', 'Analista']]), ctx);
  assert.deepEqual(r.issues.map(i => [i.row, i.field]), [[2, 'display_name'], [3, 'job_title']]);
  assert.deepEqual(r.rows.map(x => x.email), ['c@x.com']);
});

test('5.5 fully blank lines are ignored, half-filled ones still fail', () => {
  const r = previewTeamImport(sheet([['a@x.com', 'Ana', '', ''], ['', '', '', ''], ['', 'Sin correo', '', '']]), ctx);
  assert.equal(r.rows.length, 1);
  assert.deepEqual(r.issues.map(i => [i.row, i.code]), [[4, 'INVALID_EMAIL']]);
});

test('5.5 the errors file explains each code', () => {
  const route = fs.readFileSync('app/api/teams/[organizationId]/import/route.ts', 'utf8');
  assert.match(route, /\['fila','campo','error','explicación'\]/);
  assert.match(route, /IMPORT_ISSUE_LABELS\[i\.code\]/);
});
