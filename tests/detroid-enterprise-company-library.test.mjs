import test from 'node:test';
import assert from 'node:assert/strict';
import {companyLibraryService, companyHash} from '../lib/detroid/enterprise/company-library.ts';

function fixture() {
  const roles = new Map([['author', 'owner'], ['reviewer', 'admin'], ['learner', 'learner']]);
  const access = {async loadAccessSnapshot(userId, organizationId) {
    const role = roles.get(userId);
    return {profile: role ? {id: userId, status: 'active'} : null, organization: {id: organizationId, active: true},
      membership: organizationId === 'org_a' && role ? {userId, organizationId, role, active: true} : null, laboratoryGrants: []};
  }};
  const rows = new Map(); const key = s => s.organizationId + '/' + s.companyId;
  const repository = {
    async read(s) { return structuredClone(rows.get(key(s)) ?? null); },
    async transaction(s, work) {
      const current = structuredClone(rows.get(key(s)) ?? null);
      const {next, receipt} = await work(current);
      assert.ok(next.revision === (current?.revision ?? 0) || next.revision === (current?.revision ?? 0) + 1);
      rows.set(key(s), structuredClone(next)); return structuredClone(receipt);
    },
  };
  const svc = companyLibraryService({repository, access, clock: () => '2026-10-27T20:00:00.000Z'});
  const req = (rev, id, version = 1) => ({organizationId: 'org_a', companyId: 'acme', version, expectedRevision: rev, requestId: id});
  const input = {name: 'Ficticia Andina', sector: 'Logística', context: 'Empresa ficticia que distribuye repuestos en tres regiones.',
    challenges: ['Retrasos en entregas'], resources: ['Equipo de soporte de 5 personas'], objectives: ['Reducir quejas un 20 %']};
  return {svc, req, input, rows, roles};
}
async function publishV1(f) {
  await f.svc.save('author', f.req(0, 's1'), f.input);
  await f.svc.submitForReview('author', f.req(1, 'sub1'));
  await f.svc.review('reviewer', f.req(2, 'rev1'), 'approve', true);
  return f.svc.publish('reviewer', f.req(3, 'pub1'));
}

test('draft -> review by another person with privacy check -> published', async () => {
  const f = fixture();
  const r = await publishV1(f);
  assert.equal(r.state, 'published'); assert.equal(r.revision, 4);
  assert.equal(r.contentHash, companyHash(f.rows.get('org_a/acme').versions[0].company));
});
test('author cannot approve own company; approval requires privacy review', async () => {
  const f = fixture();
  await f.svc.save('author', f.req(0, 's1'), f.input); await f.svc.submitForReview('author', f.req(1, 'sub1'));
  await assert.rejects(f.svc.review('author', f.req(2, 'r_self'), 'approve', true), /SEPARATION_OF_DUTIES/);
  await assert.rejects(f.svc.review('reviewer', f.req(2, 'r_np'), 'approve', false), /PRIVACY_REVIEW_REQUIRED/);
  await assert.rejects(f.svc.publish('reviewer', f.req(2, 'p_early')), /HUMAN_APPROVAL_REQUIRED/);
});
test('request_changes returns to draft and clears approval on the next save', async () => {
  const f = fixture();
  await f.svc.save('author', f.req(0, 's1'), f.input); await f.svc.submitForReview('author', f.req(1, 'sub1'));
  const r = await f.svc.review('reviewer', f.req(2, 'rev1'), 'request_changes', true);
  assert.equal(r.state, 'draft');
  await f.svc.save('author', f.req(3, 's2'), {...f.input, sector: 'Distribución'});
  assert.equal(f.rows.get('org_a/acme').versions[0].review, null);
});
test('published is immutable; changes require a fork from published or archived', async () => {
  const f = fixture(); await publishV1(f);
  await assert.rejects(f.svc.save('author', f.req(4, 's_after'), f.input), /IMMUTABLE_COMPANY_VERSION/);
  await assert.rejects(f.svc.save('author', f.req(4, 's_v2', 2), f.input), /FORK_REQUIRED/);
  const fork = await f.svc.fork('author', f.req(4, 'fork2', 2));
  assert.equal(fork.state, 'draft');
  await f.svc.save('author', f.req(5, 's_v2b', 2), {...f.input, objectives: ['Bajar el tiempo de respuesta']});
  assert.equal(f.rows.get('org_a/acme').versions[0].state, 'published'); // v1 untouched
});
test('real contact data and non-members are rejected', async () => {
  const f = fixture();
  await assert.rejects(f.svc.save('author', f.req(0, 'pii'), {...f.input, context: 'Escribe a juan.perez@empresa.com para detalles'}), /INVALID_SYNTHETIC_CONTEXT/);
  await assert.rejects(f.svc.save('learner', f.req(0, 'l1'), f.input), /NOT_FOUND/);
  await assert.rejects(f.svc.save('stranger', f.req(0, 'x1'), f.input), /NOT_FOUND/);
});
test('idempotent replay and compare-and-swap', async () => {
  const f = fixture();
  const a = await f.svc.save('author', f.req(0, 's1'), f.input);
  assert.deepEqual(await f.svc.save('author', f.req(0, 's1'), f.input), a);
  await assert.rejects(f.svc.save('author', f.req(0, 's1'), {...f.input, sector: 'Otro'}), /IDEMPOTENCY_CONFLICT/);
  await assert.rejects(f.svc.submitForReview('author', f.req(0, 'stale')), /REVISION_CONFLICT/);
});
test('scenarios resolve only an exact published, approved snapshot', async () => {
  const f = fixture(); const pub = await publishV1(f);
  const ok = await f.svc.resolve('learner', 'org_a', {companyId: 'acme', version: 1, contentHash: pub.contentHash}).catch(e => e);
  assert.match(String(ok), /NOT_FOUND/); // learner has no lab read
  const c = await f.svc.resolve('reviewer', 'org_a', {companyId: 'acme', version: 1, contentHash: pub.contentHash});
  assert.equal(c.name, 'Ficticia Andina'); assert.equal(c.dataClassification, 'synthetic');
  assert.equal(await f.svc.resolve('reviewer', 'org_a', {companyId: 'acme', version: 1, contentHash: 'f'.repeat(64)}), null);
  await f.svc.fork('author', f.req(4, 'fork2', 2));
  const v2 = f.rows.get('org_a/acme').versions[1];
  assert.equal(await f.svc.resolve('reviewer', 'org_a', {companyId: 'acme', version: 2, contentHash: v2.contentHash}), null); // draft
});
test('tampered stored content is detected', async () => {
  const f = fixture(); await publishV1(f);
  f.rows.get('org_a/acme').versions[0].company.context = 'Texto alterado en la base';
  await assert.rejects(f.svc.archive('reviewer', f.req(4, 'arch')), /COMPANY_STORE_CORRUPT/);
});
