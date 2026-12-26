import test from 'node:test';
import assert from 'node:assert/strict';
import { addonRight, catalogMatchesApproval } from '../lib/expansion/marketplace-rules.ts';

test('5.6 the live add-on catalog matches the owner-approved prices exactly', () => {
  const r = catalogMatchesApproval();
  assert.deepEqual(r.unapproved, [], 'Precio o complemento sin aprobar: actualiza APPROVED_ADDON_PRICES solo con aprobación del dueño');
  assert.deepEqual(r.missing, []);
  assert.equal(r.ok, true);
});

test('5.6 a new or changed price is caught', () => {
  assert.equal(catalogMatchesApproval([{ key: 'tool_labs', kind: 'monthly', cents: 1 }]).ok, false);
});

test('5.6 rights: employees never buy, Pro inclusions apply, Bloque 6 stays reserved', () => {
  assert.deepEqual(addonRight('tool_labs', { kind: 'company_member', plan: 'pro' }), { key: 'tool_labs', visible: true, canBuy: false, reason: 'company_decides' });
  assert.equal(addonRight('tool_labs', { kind: 'company_admin', plan: 'pro' }).reason, 'company_admin_only');
  assert.equal(addonRight('ai_simulator', { kind: 'individual', plan: 'pro' }).reason, 'included');
  assert.equal(addonRight('ai_simulator', { kind: 'individual', plan: 'free' }).canBuy, true);
  for (const kind of ['individual', 'company_member', 'company_admin']) assert.equal(addonRight('job_search', { kind, plan: 'pro' }).visible, false);
  assert.equal(addonRight('nope', { kind: 'individual', plan: 'pro' }).reason, 'unknown');
});
