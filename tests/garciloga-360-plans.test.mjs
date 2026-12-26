import test from 'node:test';
import assert from 'node:assert/strict';
import { PLANS, PLAN_CATALOG_STATUS, PROPOSED_PRICES_MXN, resolvePlan, accessDecision, decide360Cycle } from '../lib/commercial/garciloga-360-plans.mjs';

const ok = { contractStatus: 'active', seatStatus: 'active' };

test('catalog is a non-billable draft and prices still require owner approval', () => {
  assert.equal(PLAN_CATALOG_STATUS, 'draft_not_billable');
  assert.equal(PROPOSED_PRICES_MXN.status, 'requires_owner_approval');
  assert.deepEqual(Object.keys(PLANS).sort(), ['complete', 'core', 'empresa_free', 'growth', 'personal_aprende', 'personal_free', 'personal_profesional', 'workforce'].sort());
});

test('plans inherit rights upward and never lose a capability', () => {
  const order = ['empresa_free', 'core', 'workforce', 'growth', 'complete'];
  for (let i = 1; i < order.length; i++) {
    const lower = resolvePlan(order[i - 1]).entitlements, upper = resolvePlan(order[i]).entitlements;
    for (const e of lower) assert.ok(upper.includes(e), `${order[i]} must include ${e}`);
  }
  assert.deepEqual(resolvePlan('empresa_free').entitlements, []);
  assert.ok(resolvePlan('personal_profesional').entitlements.includes('academy'));
  assert.deepEqual(resolvePlan('core').reviewModes, ['90']);
  assert.deepEqual(resolvePlan('workforce').reviewModes, ['90', '180']);
  assert.ok(resolvePlan('growth').reviewModes.includes('360'));
  assert.deepEqual(resolvePlan('complete').reviewModes, ['90', '180', '270', '360']);
  assert.equal(resolvePlan('growth').included360CyclesPerYear, 1);
  assert.equal(resolvePlan('complete').included360CyclesPerYear, 2);
  assert.equal(resolvePlan('workforce').included360CyclesPerYear, 0);
});

test('same plan, different roles: different tools; admin-only tools never reach managers/employees', () => {
  const a = accessDecision({ planKey: 'complete', role: 'admin', ...ok });
  const m = accessDecision({ planKey: 'complete', role: 'manager', ...ok });
  const e = accessDecision({ planKey: 'complete', role: 'employee', ...ok });
  assert.notDeepEqual(a.tools, m.tools); assert.notDeepEqual(m.tools, e.tools);
  for (const t of ['screening', 'desempeno_admin', 'talent', 'ajustes', 'personas']) {
    assert.ok(a.tools.includes(t), 'admin has ' + t);
    assert.ok(!m.tools.includes(t) && !e.tools.includes(t), 'non-admin lacks ' + t);
  }
});

test('changing plan (contract update or other organization) changes the menu', () => {
  const core = accessDecision({ planKey: 'core', role: 'admin', ...ok }).tools;
  const growth = accessDecision({ planKey: 'growth', role: 'admin', ...ok }).tools;
  assert.ok(!core.includes('formacion') && growth.includes('formacion'));
  assert.ok(!core.includes('talent') && growth.includes('talent'));
});

test('a non-contracted module never appears as operational', () => {
  const free = accessDecision({ planKey: 'empresa_free', role: 'admin', ...ok });
  assert.deepEqual(free.entitlements, []);
  for (const t of ['ausencias', 'asistencia', 'desempeno', 'screening', 'formacion', 'talent']) assert.ok(!free.tools.includes(t), t);
  assert.equal(free.premium, false);
});

test('fail-closed: suspended, cancelled, unknown contract and connection errors grant no premium', () => {
  for (const contractStatus of ['suspended', 'cancelled', 'unknown', undefined, null]) {
    const d = accessDecision({ planKey: 'complete', role: 'admin', contractStatus, seatStatus: 'active' });
    assert.equal(d.premium, false); assert.deepEqual(d.entitlements, []); assert.match(d.reason, /^contract_/);
  }
  const net = accessDecision({ planKey: 'complete', role: 'admin', ...ok, connectionError: true });
  assert.equal(net.premium, false); assert.equal(net.reason, 'connection_error'); assert.deepEqual(net.entitlements, []);
  const unknownPlan = accessDecision({ planKey: 'platinum', role: 'admin', ...ok });
  assert.equal(unknownPlan.premium, false); assert.equal(unknownPlan.reason, 'unknown_plan');
});

test('seats: active and extended grant the plan; unassigned and expired do not', () => {
  assert.equal(accessDecision({ planKey: 'growth', role: 'employee', contractStatus: 'active', seatStatus: 'active' }).premium, true);
  assert.equal(accessDecision({ planKey: 'growth', role: 'employee', contractStatus: 'active', seatStatus: 'extended' }).premium, true);
  assert.equal(accessDecision({ planKey: 'growth', role: 'employee', contractStatus: 'active', seatStatus: 'unassigned' }).reason, 'seat_unassigned');
  assert.equal(accessDecision({ planKey: 'growth', role: 'employee', contractStatus: 'active', seatStatus: 'expired' }).reason, 'seat_expired');
  assert.deepEqual(accessDecision({ planKey: 'growth', role: 'employee', contractStatus: 'active', seatStatus: 'expired' }).entitlements, []);
});

test('guests and unknown roles get no tools', () => {
  for (const role of ['guest', undefined, 'superuser']) {
    const d = accessDecision({ planKey: 'complete', role, ...ok });
    assert.deepEqual(d.tools, []); assert.deepEqual(d.entitlements, []); assert.equal(d.premium, false);
  }
});

test('Cert 3: thresholds 11..101 and no individual 360', () => {
  assert.throws(() => decide360Cycle({ planKey: 'workforce', evaluatedPeople: 11, licensedSeats: 50 }), /360_GROUP_MIN_12/);
  assert.throws(() => decide360Cycle({ planKey: 'complete', evaluatedPeople: 1, licensedSeats: 50 }), /360_GROUP_MIN_12/);
  const expect = { 12: 'team', 13: 'business', 21: 'business', 22: 'corporate', 45: 'corporate', 46: 'enterprise', 100: 'enterprise' };
  for (const [n, pkg] of Object.entries(expect)) {
    const d = decide360Cycle({ planKey: 'workforce', evaluatedPeople: Number(n), licensedSeats: 200 });
    assert.equal(d.charge, true); assert.equal(d.quote.packageKey, pkg, n);
  }
  assert.throws(() => decide360Cycle({ planKey: 'workforce', evaluatedPeople: 101, licensedSeats: 200 }), /MULTIPLE_CYCLES/);
});

test('Cert 3: a cycle included in Growth/Complete is not charged; beyond the allowance it is', () => {
  const g1 = decide360Cycle({ planKey: 'growth', evaluatedPeople: 30, licensedSeats: 40, includedCyclesUsedThisYear: 0 });
  assert.equal(g1.charge, false); assert.equal(g1.source, 'included_in_plan'); assert.equal(g1.remainingIncludedAfter, 0);
  const g2 = decide360Cycle({ planKey: 'growth', evaluatedPeople: 30, licensedSeats: 40, includedCyclesUsedThisYear: 1 });
  assert.equal(g2.charge, true); assert.equal(g2.quote.packageKey, 'corporate');
  assert.equal(decide360Cycle({ planKey: 'complete', evaluatedPeople: 30, licensedSeats: 40, includedCyclesUsedThisYear: 1 }).charge, false);
  assert.equal(decide360Cycle({ planKey: 'complete', evaluatedPeople: 30, licensedSeats: 40, includedCyclesUsedThisYear: 2 }).charge, true);
});

test('included cycle requires the evaluated people to be licensed; managed (human) service is always separate', () => {
  assert.equal(decide360Cycle({ planKey: 'complete', evaluatedPeople: 30, licensedSeats: 20 }).charge, true);
  const managed = decide360Cycle({ planKey: 'complete', evaluatedPeople: 30, licensedSeats: 40, variant: 'managed_standard' });
  assert.equal(managed.charge, true); assert.equal(managed.quote.variant, 'managed_standard');
  assert.equal(decide360Cycle({ planKey: 'core', evaluatedPeople: 12, licensedSeats: 20 }).charge, true);
});

import { readFileSync } from 'node:fs';
const sql = readFileSync(new URL('../supabase/migrations/20261120101000_garciloga_plan_catalog.sql', import.meta.url), 'utf8');

test('DB catalog seed matches the plan module (prices, inheritance, cycles, entitlements)', () => {
  const rows = [...sql.matchAll(/\('([a-z_]+)','(personal|company)','[^']+',(null|'[a-z_]+'),'\{([0-9,]*)\}',(\d+),(\d+),(\d+),(\d+)\)/g)];
  assert.equal(rows.length, Object.keys(PLANS).length);
  for (const [, key, audience, inherits, modes, cycles, annual, monthly] of rows) {
    const plan = PLANS[key]; assert.ok(plan, key);
    assert.equal(audience, plan.audience, key);
    assert.equal(inherits === 'null' ? null : inherits.slice(1, -1), plan.inherits, key);
    assert.deepEqual(modes ? modes.split(',') : [], [...plan.reviewModes], key);
    assert.equal(Number(cycles), plan.included360CyclesPerYear ?? 0, key);
    assert.equal(Number(annual), PROPOSED_PRICES_MXN[key].annualMonthly, key);
    assert.equal(Number(monthly), PROPOSED_PRICES_MXN[key].monthly, key);
  }
  const entBlock = sql.slice(sql.indexOf('insert into public.commercial_plan_entitlements'), sql.indexOf('on conflict do nothing'));
  const seeded = [...entBlock.matchAll(/\('([a-z_]+)','([a-z_]+)'\)/g)].map(m => `${m[1]}:${m[2]}`).sort();
  const lib = Object.entries(PLANS).flatMap(([k, p]) => p.entitlements.map(e => `${k}:${e}`)).sort();
  assert.deepEqual(seeded, lib);
  assert.match(sql, /'starter','pro','enterprise','empresa_free','core','workforce','growth','complete'/, 'legacy plans stay valid');
  assert.doesNotMatch(sql, /create or replace function public\.commercial_recompute/i, 'recompute untouched');
});

test('retention cron is secret-protected, flag-gated, service-role only and logs no candidate data', () => {
  const src = readFileSync(new URL('../app/api/cron/screening-retention/route.ts', import.meta.url), 'utf8');
  assert.match(src, /timingSafeEqual/); assert.match(src, /secret\.length<16|secret\.length < 16/);
  assert.match(src, /screeningEnabled\(\)\) return reply\(\{ enabled: false \}/);
  assert.match(src, /SCREENING_RETENTION_DAYS = 30/);
  assert.doesNotMatch(src, /console\.(log|info|error)/);
  assert.doesNotMatch(src, /candidate_(name|email)/);
  const vercel = JSON.parse(readFileSync(new URL('../vercel.json', import.meta.url), 'utf8'));
  assert.ok(vercel.crons.some(c => c.path === '/api/cron/screening-retention'));
  const mig = readFileSync(new URL('../supabase/migrations/20261120100000_screening_retention_sweep.sql', import.meta.url), 'utf8');
  assert.match(mig, /grant execute on function public\.screening_retention_sweep\(integer,integer\) to service_role/);
  assert.doesNotMatch(mig, /screening_retention_sweep\(integer,integer\) to (anon|authenticated)/);
});

test('Stripe TEST plan checkout: test keys only, admin first, legacy audit, prorated upgrades, idempotent', () => {
  const lib = readFileSync(new URL('../lib/commercial/plan-test-checkout-server.ts', import.meta.url), 'utf8');
  assert.match(lib, /GARCILOGA_PLAN_STRIPE_TEST_CHECKOUT === "1"/);
  assert.match(lib, /STRIPE_TEST_SECRET_KEY\.startsWith\("sk_test_"\)/);
  assert.match(lib, /assertStripeTestOnly\(key\)/);
  assert.doesNotMatch(lib, /STRIPE_SECRET_KEY\b/, 'never the live key variable');
  assert.ok(lib.indexOf('["owner", "admin"].includes(me.role)') < lib.indexOf('createAdminSupabase()'), 'authorize before service client');
  assert.match(lib, /requireEnterpriseNoLegacyDoubleCharge/);
  assert.match(lib, /proration_behavior: "create_prorations"/);
  assert.match(lib, /idempotencyKey: `plan-checkout-\$\{args\.requestKey\}`/);
  assert.match(lib, /price\.livemode \|\| price\.currency !== "mxn" \|\| price\.unit_amount !== unitAmountCents/);
  assert.match(lib, /session\.livemode \|\| !session\.url/);
});

test('Stripe TEST plan webhook: signature required, live events refused, unreconciled events retried; live webhook untouched', () => {
  const wh = readFileSync(new URL('../app/api/commercial/plan-test-webhook/route.ts', import.meta.url), 'utf8');
  assert.match(wh, /constructEvent\(raw, signature, secret\)/);
  assert.match(wh, /event\.livemode\) return reject\(400, "LIVE_EVENT_FORBIDDEN"\)/);
  assert.match(wh, /GARCILOGA_PLAN_STRIPE_TEST_WEBHOOK_SECRET/);
  assert.match(wh, /status: 503/);
  assert.match(wh, /commercial_plan_test_apply/);
  const live = readFileSync(new URL('../app/api/stripe/webhook/route.ts', import.meta.url), 'utf8');
  assert.doesNotMatch(live, /garciloga_plan|commercial_plan_test/);
  const mig = readFileSync(new URL('../supabase/migrations/20261120120000_plan_stripe_test_checkout.sql', import.meta.url), 'utf8');
  assert.match(mig, /commercial_plan_test_apply\(text,text,uuid,text,text,timestamptz\) to service_role/);
  assert.doesNotMatch(mig, /commercial_plan_test_apply\(text,text,uuid,text,text,timestamptz\) to (anon|authenticated)/);
  assert.match(mig, /'\^cs_test_\[A-Za-z0-9\]\+\$'/);
});

test('recompute migration keeps 20261114140000 intact except the plan block', () => {
  const prev = readFileSync(new URL('../supabase/migrations/20261114140000_commercial_recompute_preserve_manual_grants.sql', import.meta.url), 'utf8');
  const next = readFileSync(new URL('../supabase/migrations/20261120110000_commercial_recompute_plan_entitlements.sql', import.meta.url), 'utf8');
  const fn = t => t.slice(t.indexOf('CREATE OR REPLACE FUNCTION public.commercial_recompute_entitlements'), t.indexOf('end $function$;', t.indexOf('CREATE OR REPLACE FUNCTION public.commercial_recompute_entitlements')));
  const a = fn(prev), b = fn(next);
  const start = b.indexOf(' -- Plan del contrato vigente'), end = b.indexOf(' for r in select e.* from public.organization_module_entitlements e');
  assert.ok(start > 0 && end > start);
  assert.equal(b.slice(0, start) + b.slice(end), a, 'only the plan block differs');
});
