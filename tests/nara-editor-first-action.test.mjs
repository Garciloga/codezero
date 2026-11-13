import test from 'node:test';
import assert from 'node:assert/strict';
import {naraEditorFixture, target, targetKey, findAll, tick} from './helpers/nara-editor-fixture.mjs';
const settle = async () => {await tick(); await tick();};
const text = x => findAll(x.render(), n => n.type === 'textarea')[0].props.value;

test('creation sends once before commit and remains locked until the successful refresh finishes', async t => {
  const x = naraEditorFixture({holdRefresh: true}); t.after(x.dispose); x.fill(); x.locale('en');
  const submit = x.submit(); submit(); submit();
  assert.equal(x.requests.length, 1);
  assert.deepEqual(x.requests[0], {url: '/api/admin/nara-publications', method: 'POST', credentials: 'same-origin',
    headers: {'Content-Type': 'application/json'}, body: {action: 'draft_create', provider: target.provider,
      channel: target.channel, accountId: target.accountId, locale: 'en', text: 'Synthetic draft', dueAt: x.dueAt, media: []}});
  assert.ok(findAll(x.render(), n => ['input','textarea','select','button'].includes(n.type)).every(n => n.props.disabled));
  x.resolve(0); await settle(); assert.equal(x.refreshes(), 1);
  submit(); x.submit()(); assert.equal(x.requests.length, 1); assert.equal(text(x), 'Synthetic draft');
  x.releaseRefresh(); await settle(); assert.equal(text(x), ''); assert.equal(x.cancellations(), 0);
  x.fill(); x.submit()(); assert.equal(x.requests.length, 2); x.resolve(1); await settle();
});

test('editing retains exact revision/status/destination conditions and closes once after refresh', async t => {
  const x = naraEditorFixture({editing: true, holdRefresh: true}); t.after(x.dispose);
  const submit = x.submit(); submit(); submit(); assert.equal(x.requests.length, 1);
  assert.deepEqual(x.requests[0].body, {action: 'draft_update', jobId: x.initial.id, expectedRevision: 7,
    expectedStatus: 'approved', provider: target.provider, channel: target.channel, accountId: target.accountId,
    locale: 'en', text: 'Synthetic draft', dueAt: x.dueAt, media: []});
  x.resolve(0); await settle(); assert.equal(x.cancellations(), 0); assert.equal(x.refreshes(), 1);
  x.submit()(); assert.equal(x.requests.length, 1);
  x.releaseRefresh(); await settle(); assert.equal(x.cancellations(), 1);
});

test('HTTP conflict and network failures keep fields and release the gate for explicit retry', async t => {
  const x = naraEditorFixture(); t.after(x.dispose); x.fill();
  x.submit()(); x.resolve(0, 409, {error: 'DUPLICATE_CONTENT'}); await settle();
  assert.equal(text(x), 'Synthetic draft'); assert.equal(x.refreshes(), 0);
  assert.equal(findAll(x.render(), n => n.props?.role === 'alert')[0].props.children, 'DUPLICATE_CONTENT');
  x.submit()(); x.reject(1); await settle(); assert.equal(x.requests.length, 2); assert.equal(text(x), 'Synthetic draft');
  x.submit()(); x.resolve(2); await settle(); assert.equal(x.refreshes(), 1); assert.equal(text(x), '');
});

test('refresh failure preserves the existing error/retry contract without automatic resubmission', async t => {
  const x = naraEditorFixture({editing: true}); t.after(x.dispose); x.failRefresh(true);
  x.submit()(); x.resolve(0); await settle();
  assert.equal(x.requests.length, 1); assert.equal(x.cancellations(), 0); assert.equal(text(x), 'Synthetic draft');
  assert.equal(findAll(x.render(), n => n.props?.role === 'alert')[0].props.children, 'Synthetic refresh failure');
  x.failRefresh(false); x.submit()(); assert.equal(x.requests.length, 2); x.resolve(1); await settle();
  assert.equal(x.cancellations(), 1);
});

test('empty/oversized text and invalid or past dates do not claim the gate', async t => {
  const x = naraEditorFixture(); t.after(x.dispose);
  x.submit()(); x.fill(); x.inputText(' '); x.submit()();
  x.inputText('x'.repeat(5001)); x.submit()(); x.inputText('Synthetic draft');
  x.inputDate('invalid'); x.submit()(); x.inputDate('2000-01-01T12:00'); x.submit()();
  assert.equal(x.requests.length, 0);
  x.fill(); x.submit()(); assert.equal(x.requests.length, 1); x.resolve(0); await settle();
});

test('missing or unknown target remains invalid and later valid configuration can save', async t => {
  const x = naraEditorFixture({targets: []}); t.after(x.dispose); x.fill(); x.submit()();
  assert.equal(x.requests.length, 0); x.setTargets([target]); x.selectTarget('unknown'); x.submit()();
  assert.equal(x.requests.length, 0); x.selectTarget(targetKey); x.submit()(); assert.equal(x.requests.length, 1);
  x.resolve(0); await settle();
});
