import test from 'node:test'; import assert from 'node:assert/strict'; import {readFileSync} from 'node:fs';
import {SERVICE_CATALOG, buildQuote, canMove, projectProgress, findService} from '../lib/features/business-intelligence/domain/services.ts';
test('catalog has the 8 proposed services and matches the DB check', () => {
 assert.equal(SERVICE_CATALOG.length, 8);
 const sql = readFileSync(new URL('../supabase/migrations/20261104100000_business_intel_foundation.sql', import.meta.url), 'utf8');
 for (const s of SERVICE_CATALOG) assert.ok(sql.includes("'" + s.key + "'"), s.key);
});
test('quote in integer cents, bounded, never billed', () => {
 const q = buildQuote(findService('support_audit'), {scopeMultiplier: 1.5, discountPct: 10});
 assert.deepEqual(q, {currency:'USD',subtotal_cents:360000,discount_cents:36000,total_cents:324000,estimated_days:23,billing_status:'not_billed'});
 assert.throws(() => buildQuote(findService('kpi_setup'), {scopeMultiplier: 9, discountPct: 0}));
 assert.throws(() => buildQuote(findService('kpi_setup'), {scopeMultiplier: 1, discountPct: 50}));
});
test('execution state machine', () => {
 assert.ok(canMove('requested','diagnosing')); assert.ok(canMove('quoted','approved')); assert.ok(!canMove('requested','in_progress')); assert.ok(!canMove('closed','in_progress'));
});
test('milestone progress and overdue', () => { assert.deepEqual(projectProgress([{status:'done',due_on:null},{status:'pending',due_on:'2026-01-01'}], '2026-06-01'), {pct:50,overdue:1}); });
