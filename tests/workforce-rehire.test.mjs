import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { REHIRE_MESSAGES, rehireErrorCode, validRehireInput } from '../lib/workforce/rehire.mjs';

const id = '11111111-2222-4333-8444-555555555555';

test('rehire input defaults to the least privileged role and rejects admin', () => {
  assert.deepEqual(validRehireInput({ userId: id, startDate: '2026-12-01', jobTitle: '  Analista  ', role: '' }),
    { ok: true, userId: id, startDate: '2026-12-01', jobTitle: 'Analista', role: 'learner' });
  for (const role of ['admin', 'owner', 'superadmin']) assert.equal(validRehireInput({ userId: id, startDate: '2026-12-01', jobTitle: 'Analista', role }).error, 'invalid_role');
  assert.equal(validRehireInput({ userId: 'x', startDate: '2026-12-01', jobTitle: 'Analista', role: 'learner' }).error, 'invalid');
  assert.equal(validRehireInput({ userId: id, startDate: '01/12/2026', jobTitle: 'Analista', role: 'learner' }).error, 'invalid_start');
  assert.equal(validRehireInput({ userId: id, startDate: '2026-12-01', jobTitle: 'A', role: 'learner' }).error, 'invalid_job_title');
});

test('database errors map to known messages; unknown ones stay generic', () => {
  for (const code of ['CONTRACT_STILL_OPEN', 'REHIRE_PENDING', 'SEAT_LIMIT', 'FORBIDDEN', 'START_BEFORE_DEPARTURE']) {
    const key = rehireErrorCode(`ERROR: ${code}`);
    assert.ok(REHIRE_MESSAGES[key], key);
  }
  assert.equal(rehireErrorCode('duplicate key value'), 'failed');
  for (const r of ['queued', 'prepared', 'failed', 'unavailable']) assert.ok(REHIRE_MESSAGES['started_' + r]);
});

test('route and page stay owner/admin only and never reactivate without acceptance', () => {
  const route = readFileSync(new URL('../app/api/company/rehire/route.ts', import.meta.url), 'utf8');
  const page = readFileSync(new URL('../app/teams/[organizationId]/recontratacion/page.tsx', import.meta.url), 'utf8');
  const sql = readFileSync(new URL('../supabase/migrations/20261127200000_company_rehires.sql', import.meta.url), 'utf8');
  assert.match(route, /trustedWorkspaceMutation/);
  assert.match(route, /if \(!session\?\.manager\)/);
  assert.match(page, /if \(!session\?\.manager\) notFound\(\)/);
  assert.doesNotMatch(route, /organization_memberships/);
  assert.match(sql, /create_company_invitation\(p_org,p_actor,v_email,p_role,null,null\)/);
  assert.match(sql, /p_role not in \('learner','supervisor','manager'\)/);
  assert.match(sql, /REHIRE_IDENTITY_MISMATCH/);
  assert.match(sql, /contract_status='ENDED'/);
});
