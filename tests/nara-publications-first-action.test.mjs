import test from 'node:test';
import assert from 'node:assert/strict';
import {loadTs} from './helpers/load-typescript.mjs';

const tick = () => new Promise(resolve => setImmediate(resolve));
function findButton(tree, label) {
  if (!tree || typeof tree !== 'object') return null;
  if (Array.isArray(tree)) return tree.map(child => findButton(child, label)).find(Boolean);
  if (tree.type === 'button' && tree.props.children === label) return tree;
  return findButton(tree.props?.children, label);
}

/** Unit harness: real component/event closures, mocked hook scheduling and HTTP.
 * Replays the same event closure twice before a React commit; no browser or E2E. */
async function fixture(t, status = 'draft') {
  const slots = [], effects = [], posts = [], pending = [];
  let cursor = 0, mounted = false, reads = 0, confirmations = 0, consent = true;
  const job = {id: 'job-a', workspace_id: 'workspace-a', channel: 'linkedin', account_id: 'account-a',
    account_identity: 'fixture-account', provider: 'buffer', revision: 7, status,
    due_at: '2026-12-01T12:00:00Z', approved_at: null, attempts: 0,
    created_at: '2026-11-01T12:00:00Z', preview_text: 'Fixture preview', content_hash: 'fixture-content-hash', locale: 'es', media_count: 0};
  const hooks = {
    useState(initial) {
      const index = cursor++;
      if (!(index in slots)) slots[index] = typeof initial === 'function' ? initial() : initial;
      return [slots[index], value => {slots[index] = typeof value === 'function' ? value(slots[index]) : value;}];
    },
    useRef(initial) {const index = cursor++; return slots[index] ??= {current: initial};},
    useCallback: fn => fn,
    useEffect: fn => {if (!mounted) effects.push(fn);},
  };
  const mocks = {react: hooks};
  for (const name of ['nara-publication-editor', 'nara-buffer-monitor', 'nara-editorial-ideas',
    'nara-handover-diagnostics', 'nara-phase3-readiness', 'nara-connector-observations', 'nara-autonomy-settings']) {
    mocks['./' + name] = () => null;
  }
  const Component = loadTs('app/components/nara-publications-desk.tsx', mocks).default;
  const previousWindow = globalThis.window;
  globalThis.window = {confirm: () => {confirmations++; return consent;}};
  t.after(() => {
    if (previousWindow === undefined) delete globalThis.window;
    else globalThis.window = previousWindow;
    for (const resolve of pending) resolve(503);
  });
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(url, '/api/admin/nara-publications');
    if (options.method !== 'POST') {reads++; return Response.json({jobs: [job], receipts: [], targets: []});}
    posts.push(JSON.parse(options.body));
    return new Promise(resolve => pending.push(code => resolve(Response.json({}, {status: code}))));
  });
  const render = () => {cursor = 0; const tree = Component(); mounted = true; return tree;};
  render(); for (const effect of effects) effect();
  await tick(); await tick();
  return {posts, render, job, reads: () => reads, confirmations: () => confirmations,
    consent: value => {consent = value;}, release: (index, code = 200) => pending[index](code)};
}

test('same pre-commit action closure sends only one POST and preserves the revision guards', async t => {
  const x = await fixture(t);
  const button = findButton(x.render(), 'Enviar a revisión');
  assert.ok(button);
  button.props.onClick(); button.props.onClick();
  assert.equal(x.posts.length, 1);
  assert.deepEqual(x.posts[0], {jobId: x.job.id, action: 'submit', expectedRevision: 7, expectedStatus: 'draft',
    expectedContentHash: x.job.content_hash, expectedDueAt: x.job.due_at,
    expectedProvider: x.job.provider, expectedChannel: x.job.channel, expectedAccountId: x.job.account_id});
  assert.ok(findButton(x.render(), 'Guardando…').props.disabled);
  x.release(0); await tick(); await tick();
  assert.equal(x.reads(), 2);
});

test('failed action releases its synchronous lock for an explicit retry', async t => {
  const x = await fixture(t);
  findButton(x.render(), 'Enviar a revisión').props.onClick();
  x.release(0, 409); await tick(); await tick();
  const retry = findButton(x.render(), 'Enviar a revisión');
  assert.equal(retry.props.disabled, false);
  retry.props.onClick(); retry.props.onClick();
  assert.equal(x.posts.length, 2);
  x.release(1); await tick(); await tick();
});

test('approval still requires consent; repeated activation cannot duplicate its confirmation or POST', async t => {
  const x = await fixture(t, 'pending_approval');
  const approve = findButton(x.render(), 'Aprobar esta versión');
  x.consent(false); approve.props.onClick();
  assert.equal(x.posts.length, 0);
  x.consent(true); approve.props.onClick(); approve.props.onClick();
  assert.equal(x.confirmations(), 2);
  assert.equal(x.posts.length, 1);
  assert.equal(x.posts[0].action, 'approve');
  x.release(0); await tick(); await tick();
});
