/** Enterprise 860 · bloque 11: Pocket muestra a cada perfil sus operaciones de personal, con el mismo rol mínimo que la pantalla. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { pocketTeamRole, pocketTeamModules } from '../lib/pocket/team-modules.mjs';

const org = '00000000-0000-4000-8000-000000000001';
const ids = (teamRole, edit = true, view = true) => pocketTeamModules({ organizationId: org, teamRole, canViewTimeTracking: view, canEditTimeTracking: edit }).map(m => m.id);

test('each profile sees only the operations it can perform', () => {
  assert.deepEqual([pocketTeamRole('learner'), pocketTeamRole('supervisor'), pocketTeamRole('manager'), pocketTeamRole('owner')], [null, 'supervisor', 'manager', 'admin']);
  assert.deepEqual(ids(null), []);
  assert.deepEqual(ids('supervisor'), ['team-attendance', 'kiosk']);
  assert.deepEqual(ids('manager'), ['team-attendance', 'kiosk', 'transfers', 'rotations']);
  assert.deepEqual(ids('admin'), ['team-attendance', 'kiosk', 'transfers', 'rotations', 'no-email', 'licenses', 'rehire', 'rotation-report']);
  assert.deepEqual(ids('manager', false), ['team-attendance'], 'read-only attendance hides editing tools');
  assert.deepEqual(ids('admin', false, false), ['licenses', 'rehire', 'rotation-report']);
  assert.deepEqual(pocketTeamModules({ organizationId: null, teamRole: 'admin', canViewTimeTracking: true, canEditTimeTracking: true }), []);
});

test('links point to existing screens whose guard requires at least the same profile', () => {
  const guards = {
    'team-attendance': ['app/asistencia/equipo/page.tsx', /ctx\.isManager/],
    transfers: ['app/asistencia/transferencias/page.tsx', /\["owner", "admin", "manager"\]/],
    rotations: ['app/asistencia/rotaciones/page.tsx', /ctx\.isManager/],
    'no-email': ['app/asistencia/personal-sin-correo/page.tsx', /isAdmin/],
    kiosk: ['app/asistencia/quiosco/page.tsx', /ctx\?\.isManager/],
    licenses: ['app/teams/[organizationId]/licenses/page.tsx', /manager|notFound/],
    rehire: ['app/teams/[organizationId]/recontratacion/page.tsx', /session\?\.manager/],
    'rotation-report': ['app/teams/[organizationId]/rotacion/page.tsx', /session\?\.manager/],
  };
  for (const m of pocketTeamModules({ organizationId: org, teamRole: 'admin', canViewTimeTracking: true, canEditTimeTracking: true })) {
    const [file, guard] = guards[m.id];
    assert.match(readFileSync(file, 'utf8'), guard, `${m.id}: ${file}`);
    assert.ok(m.href.includes(encodeURIComponent(org)), m.id);
  }
  assert.match(readFileSync('lib/company-server.ts', 'utf8'), /const manager=\['owner','admin'\]\.includes\(membership\.role\)/, 'teams screens are admin-only, as in Pocket');
});

test('Pocket reuses the same clock: multisite presence, offline queue and per-person lock', () => {
  assert.match(readFileSync('app/mobile/jornada/page.tsx', 'utf8'), /InicioTimeClock/);
  assert.match(readFileSync('app/inicio/time-clock-widget.tsx', 'utf8'), /<Checada organizationId=\{organizationId\}/);
  const checada = readFileSync('app/asistencia/checada.tsx', 'utf8');
  assert.match(checada, /presenceSites/);
  assert.match(checada, /locks\.request\("tt-flush:"/);
  assert.match(readFileSync('lib/pocket/workforce-access.ts', 'utf8'), /teamRole:pocketTeamRole\(role\)/);
  assert.match(readFileSync('app/mobile/pocket-modules.tsx', 'utf8'), /pocketTeamModules\(\{organizationId,teamRole/);
});
