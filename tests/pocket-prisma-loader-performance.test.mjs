import test, {before, after} from 'node:test';
import assert from 'node:assert/strict';
import {pocketFixture, prismaFixture, org, uid} from './helpers/pocket-prisma-fixtures.mjs';
const tick = () => new Promise(resolve => setImmediate(resolve));
const originalFlag = process.env.CODEZERO_PRISMA_ANALYTICS;
before(() => {process.env.CODEZERO_PRISMA_ANALYTICS = '1';});
after(() => {if (originalFlag === undefined) delete process.env.CODEZERO_PRISMA_ANALYTICS; else process.env.CODEZERO_PRISMA_ANALYTICS = originalFlag;});

test('Pocket optional content begins alongside access after user/account validation', async t => {
  let release; const gate = new Promise(resolve => {release = resolve;}); t.after(() => release());
  const x = pocketFixture({wait: q => q.table === 'access' ? gate : Promise.resolve()});
  const rendering = x.render(); await tick(); await tick();
  assert.deepEqual(x.events.slice(0, 3), ['user', 'account', 'access']);
  assert.ok(x.calls.some(q => q.table === 'private_practice_progress'));
  assert.ok(x.calls.some(q => q.table === 'learning_practice_submissions'));
  release(); await rendering;
  assert.equal(x.props.workday.organizationId, org);
  assert.equal(x.props.workday.canRequestTimeOff, false);
  assert.equal(x.props.workday.firstName, 'Persona');
  assert.equal(x.props.toolkit.recommendations.length, 1);
  assert.deepEqual(x.props.evidence.submissions.map(s => [s.title, s.reviewed, s.evidence.map(e => e.id)]), [
    ['Práctica A', true, ['evidence-a']], ['Práctica B', false, []],
  ]);
  for (const q of x.calls.filter(q => ['private_practice_progress', 'learning_practice_submissions'].includes(q.table))) {
    assert.ok(q.filters.some(f => f.column === 'user_id' && f.value === uid(1)));
  }
});

test('Pocket redirects perform no optional reads; disabled evidence starts no evidence reads', async () => {
  for (const [options, target] of [[{paused: true}, '/inicio'], [{authenticated: false}, '/login'], [{active: false}, '/profile']]) {
    const x = pocketFixture(options); await assert.rejects(x.render(), new RegExp(`REDIRECT:${target}`));
    assert.equal(x.calls.length, 0); assert.ok(!x.events.includes('access'));
  }
  const off = pocketFixture({evidence: false}); await off.render();
  assert.deepEqual(off.calls.map(q => q.table), ['private_practice_progress']); assert.equal(off.props.evidence, undefined);
  const empty = pocketFixture({noSubmissions: true}); await empty.render();
  assert.deepEqual(empty.props.evidence.submissions, []);
  assert.equal(empty.calls.length, 2);
});

test('Pocket independent failures retain recommendation fallback and evidence error panel', async () => {
  const recommendations = pocketFixture({errorTable: 'private_practice_progress'});
  await recommendations.render(); assert.deepEqual(recommendations.props.toolkit.recommendations, []);
  assert.equal(recommendations.props.evidence.submissions.length, 2);
  for (const table of ['learning_practice_submissions', 'learning_evidence_history', 'learning_mobile_evidence']) {
    const x = pocketFixture({errorTable: table}), html = await x.render();
    assert.ok(html.includes('No pudimos cargar tus entregas'));
    assert.equal(x.props.evidence, undefined); assert.equal(x.props.toolkit.recommendations.length, 1);
  }
});

test('Prisma holds all data reads until scope authorization then starts independent collections', async t => {
  let releaseScope, releaseEvidence;
  const scope = new Promise(resolve => {releaseScope = resolve;}), evidence = new Promise(resolve => {releaseEvidence = resolve;});
  t.after(() => {releaseScope(); releaseEvidence();});
  const x = prismaFixture({wait: q => q.table === 'scope' ? scope : q.table === 'learning_evidence_history' ? evidence : Promise.resolve()});
  const rendering = x.render(); await tick(); assert.equal(x.calls.length, 0);
  releaseScope(); await tick(); await tick();
  for (const table of ['learning_evidence_history', 'learning_job_profiles', 'learning_development_plans', 'learning_activity_catalog']) {
    assert.ok(x.calls.some(q => q.table === table), table);
  }
  releaseEvidence(); const result = await rendering;
  assert.equal(result.data.members.length, 20);
  assert.deepEqual(x.scopes[0], {name: 'prisma_analytics_scope', args: {p_actor: uid(99999), p_org: org, p_level: 'team'}});
});

test('Prisma preserves latest profiles, per-person evidence/order, plans and 200-person batches', async () => {
  const x = prismaFixture({count: 205}); const {data} = await x.render();
  assert.equal(data.members.length, 205);
  for (let i = 0; i < data.members.length; i++) {
    const member = data.members[i];
    assert.equal(member.userId, uid(i + 1));
    assert.equal(member.evidence.length, 3);
    assert.ok(member.evidence.every(e => e.user_id === member.userId && e.organization_id === org));
    assert.deepEqual(member.evidence.map(e => e.id), [0, 1, 2].map(j => `e-${i}-${j}`));
    assert.equal(member.plans[0].id, `plan-${i}`);
    assert.equal(member.plans[0].goals[0].key, 'planning');
    assert.equal(member.profile?.version ?? null, i % 2 ? null : 3);
  }
  const reads = x.calls.filter(q => q.table === 'learning_evidence_history');
  assert.deepEqual(reads.map(q => q.range), [[0, 499], [500, 999], [0, 499]]);
  for (const q of reads) {
    assert.ok(q.filters.some(f => f.column === 'organization_id' && f.value === org));
    assert.ok(q.filters.find(f => f.column === 'user_id').value.length <= 200);
    assert.deepEqual(q.orders.map(o => o.column), ['observed_at', 'id']);
  }
});

test('Prisma denials/empty roster/errors and organization loader preserve their contracts', async () => {
  const denied = prismaFixture({denied: true}); assert.deepEqual(await denied.render(), {forbidden: true}); assert.equal(denied.calls.length, 0);
  const anonymous = prismaFixture({authenticated: false}); assert.equal(await anonymous.render(), null); assert.equal(anonymous.calls.length, 0); assert.equal(anonymous.scopes.length, 0);
  const empty = prismaFixture({count: 0}); assert.deepEqual((await empty.render()).data.members, []);
  assert.deepEqual(empty.calls.map(q => q.table), ['learning_activity_catalog']);
  for (const errorTable of ['learning_evidence_history', 'learning_job_profiles', 'learning_development_plans']) {
    const x = prismaFixture({errorTable}); await assert.rejects(x.render(), /ANALYTICS_UNAVAILABLE/);
  }
  const organization = prismaFixture(); assert.equal((await organization.organization()).data.members.length, 20);
  assert.equal(organization.scopes[0].args.p_level, 'organization');
});


test('Prisma keeps its defensive scope filtering and no cross-request cache', async () => {
  const x = prismaFixture({corruptEvidence: true});
  const result = await x.render();
  assert.deepEqual(result.data.members[0].evidence.map(e => e.id), ['e-0-2']);
  assert.ok(result.data.members.every(m => m.evidence.every(e => e.user_id === m.userId && e.organization_id === org)));
  const reads = x.calls.length; await x.render(); assert.equal(x.calls.length, reads * 2);
  process.env.CODEZERO_PRISMA_ANALYTICS = '0';
  try {
    const disabled = prismaFixture(); assert.equal(await disabled.render(), null);
    assert.equal(disabled.calls.length, 0); assert.equal(disabled.scopes.length, 0);
  } finally {process.env.CODEZERO_PRISMA_ANALYTICS = '1';}
});
