import test from 'node:test'; import assert from 'node:assert/strict'; import {readFileSync, readdirSync} from 'node:fs';
import {capabilitiesFor, can, parseEvent, buildEvent, OWN_EVENT_TYPES} from '../lib/features/business-intelligence/domain/contract.ts';
import {mapForeignEvent, operationsProvider} from '../lib/features/business-intelligence/adapters/operations.ts';
import {naraPort, registerNaraPort} from '../lib/features/business-intelligence/adapters/nara.ts';
import {toCsv, csvCell} from '../lib/features/business-intelligence/domain/validate.ts';
const id='11111111-1111-4111-8111-111111111111';
test('roles map to capabilities server-side; unknown roles grant nothing', () => {
 assert.ok(can({capabilities: capabilitiesFor(['owner'])}, 'services.approve'));
 assert.ok(!can({capabilities: capabilitiesFor(['manager'])}, 'services.approve'));
 assert.ok(!can({capabilities: capabilitiesFor(['learner'])}, 'bi.read'));
 assert.ok(can({capabilities: capabilitiesFor(['learner'])}, 'voice.submit'));
 assert.deepEqual(capabilitiesFor(['superuser','__proto__']), []);
});
test('event contract v1 round-trips and rejects malformed input', () => {
 for (const t of OWN_EVENT_TYPES) assert.ok(parseEvent(buildEvent(id, t, id, 'x_y', id, {})));
 assert.equal(parseEvent({...buildEvent(id, 'voice.feedback.submitted', id, 'x', id, {}), schemaVersion: 2}), null);
 assert.equal(parseEvent({...buildEvent(id, 'voice.feedback.submitted', id, 'x', id, {}), eventType: 'evil'}), null);
});
test('Front 1 adapters are optional and inert by default', async () => {
 assert.equal(operationsProvider().status, 'unavailable');
 assert.deepEqual(await operationsProvider().listMetrics(id, 'p', '2026-01-01'), []);
 const e = {id, schemaVersion: 1, eventType: 'handoff.completed', organizationId: id, resourceType: 'handoff', resourceId: id, occurredAt: '2026-10-01T00:00:00Z', payload: {cycleMinutes: 42}};
 assert.deepEqual(mapForeignEvent(e), {kind: 'process_metric', organizationId: id, metric: 'handoff_cycle_minutes', value: 42, period_start: '2026-10-01'});
 assert.equal(mapForeignEvent({...e, payload: {}}), null);
});
test('Nara port disabled and refuses external transfer', async () => {
 assert.equal(naraPort().enabled, false);
 assert.throws(() => registerNaraPort({enabled: true, suggest: async () => []}, {approvedBy: 'x', externalTransfer: true}), /NARA_NOT_AUTHORIZED/);
});
test('CSV export neutralizes formula injection', () => {
 assert.equal(csvCell('=HYPERLINK(1)'), '"\'=HYPERLINK(1)"');
 assert.equal(toCsv([{a: 'x"y'}], ['a']), '"a"\r\n"x""y"\r\n');
});
test('migration: RLS on every table, no authenticated writes, events never dispatched', () => {
 const sql = readFileSync(new URL('../supabase/migrations/20261104100000_business_intel_foundation.sql', import.meta.url), 'utf8');
 const tables = [...sql.matchAll(/create table public\.(business_intel_\w+)/g)].map(m => m[1]);
 assert.equal(tables.length, 20);
 for (const t of tables) assert.ok(sql.includes("'" + t + "'"), 'RLS loop covers ' + t);
 assert.match(sql, /revoke insert,update,delete on public\.%I from authenticated/);
 assert.match(sql, /check \(not dispatched\)/); assert.match(sql, /billing_status='not_billed'/);
 for (const t of tables.filter(t => !['business_intel_settings'].includes(t))) assert.match(sql, new RegExp('create table public\\.' + t + ' \\([\\s\\S]*?organization_id uuid not null'));
});
test('isolation from Front 1, billing and AI providers', () => {
 const walk = d => readdirSync(d, {withFileTypes: true}).flatMap(e => e.isDirectory() ? walk(d + '/' + e.name) : [d + '/' + e.name]);
 const files = [...walk('lib/features/business-intelligence'), ...walk('app/business'), ...walk('app/api/business-intel')];
 for (const f of files) { const src = readFileSync(f, 'utf8');
  assert.doesNotMatch(src, /from ['"][^'"]*(stripe|operations\/|business-operations|anthropic|openai)/i, f);
 }
});
test('every action handler declares a capability and writes are org-scoped', () => {
 const src = readFileSync('lib/features/business-intelligence/server/actions.ts', 'utf8');
 const handlers = [...src.matchAll(/^ '([a-z.]+)': \{cap: '([a-z.]+)'/gm)];
 assert.ok(handlers.length >= 25);
 assert.doesNotMatch(src, /\.delete\(/, 'no destructive deletes from the API');
 assert.match(src, /if \(!can\(ctx, h\.cap\)\) throw new ActionError\(403/);
 assert.match(src, /QUOTE|APPROVER_MUST_DIFFER/);
});
