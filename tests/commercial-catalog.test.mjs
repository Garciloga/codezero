import test from "node:test";
import assert from "node:assert/strict";
import { COMMERCIAL_CATALOG, catalogItem, validateCombination, resolveEntitlements, planChange, sellableNow, assertCommercialStripeMode, stripeLookupKey } from "../lib/commercial-catalog.ts";
import { ADDON_OFFERS, BASE_PRICES } from "../lib/modular-offers.ts";
import { PLANS, subscriptionPrice } from "../lib/talent/finance/catalog.ts";
import { OPPORTUNITY_MONTHLY_CENTS } from "../lib/opportunity-pricing.ts";
import fs from "node:fs";
const ready = { tutor: true, customerSuccess: true, certificate: true };
const now = 1_800_000_000;

test("catálogo sin precios inventados: cada importe proviene de su fuente aprobada", () => {
  assert.equal(new Set(COMMERCIAL_CATALOG.map(x => x.key)).size, COMMERCIAL_CATALOG.length);
  for (const [k, c] of Object.entries(BASE_PRICES)) assert.equal(catalogItem(`plan_${k}`).priceCents, c);
  for (const o of ADDON_OFFERS) assert.equal(catalogItem(o.key).priceCents, o.cents);
  for (const p of Object.keys(PLANS)) assert.equal(catalogItem(`talent_${p}`).priceCents, subscriptionPrice(p, "enterprise", "month"));
  assert.equal(catalogItem("opportunities").priceCents, OPPORTUNITY_MONTHLY_CENTS);
  assert.equal(catalogItem("plan_enterprise").priceCents, null);
  for (const x of COMMERCIAL_CATALOG) if (x.priceCents === null) assert.equal(x.sellable, false, x.key);
});

test("catálogo TS y semilla SQL tienen las mismas claves y flujos", () => {
  const sql = fs.readFileSync(new URL("../supabase/migrations/20261107090000_commercial_modules_entitlements.sql", import.meta.url), "utf8");
  const seeded = [...sql.matchAll(/\('([a-z_]+)','(learning|company|talent|opportunities)','(\w+)','([\w:-]+)',(true|false),'\{([^}]*)\}'/g)];
  for (const [, key, product, kind, flow, , ents] of seeded) {
    const it = catalogItem(key); assert.ok(it, key);
    assert.equal(it.product, product); assert.equal(it.kind, kind); assert.equal(it.flow, flow);
    assert.deepEqual([...it.entitlements].sort(), ents.split(",").sort(), key);
  }
  for (const it of COMMERCIAL_CATALOG) if (it.flow === "commercial-v1" && it.sellable) assert.ok(seeded.some(s => s[1] === it.key), `falta semilla ${it.key}`);
});

test("Garciloga Talent y productos existentes conservan su flujo de cobro", () => {
  for (const k of ["talent_desk", "talent_growth", "talent_scale", "talent_service_scorecard"]) assert.equal(catalogItem(k).flow, "legacy:talent-finance");
  assert.equal(catalogItem("plan_pro").flow, "legacy:base-checkout");
  assert.equal(catalogItem("company_seats").flow, "legacy:company-seats");
  assert.equal(catalogItem("opportunities").flow, "legacy:opportunities-v1");
  for (const k of ["talent_growth", "plan_pro", "opportunities", "company_seats"]) assert.equal(sellableNow(catalogItem(k), ready), false);
});

test("combinaciones: base requerida, exclusiones, inclusiones Pro y límites de asientos", () => {
  assert.deepEqual(validateCombination("free", [{ key: "ai_tutor", quantity: 1 }]).errors, ["BASE_REQUIRED:ai_tutor"]);
  assert.deepEqual(validateCombination("pro", [{ key: "ai_tutor", quantity: 1 }]).errors, ["ALREADY_INCLUDED:ai_tutor"]);
  assert.ok(validateCombination("starter", [{ key: "routes_three", quantity: 1 }, { key: "routes_all", quantity: 1 }]).errors.some(e => e.startsWith("EXCLUDES")));
  assert.ok(validateCombination("starter", [{ key: "technical_teams", quantity: 4 }]).errors.includes("QUANTITY:technical_teams"));
  assert.ok(validateCombination("starter", [{ key: "technical_teams", quantity: 5 }]).ok);
  assert.ok(validateCombination("starter", [{ key: "ai_tutor", quantity: 1 }, { key: "ai_tutor", quantity: 1 }]).errors.includes("DUPLICATE:ai_tutor"));
  assert.ok(validateCombination("starter", [{ key: "nope", quantity: 1 }]).errors.includes("UNKNOWN:nope"));
  assert.ok(validateCombination("starter", [{ key: "plan_pro", quantity: 1 }]).errors.includes("BASE_IN_SELECTION:plan_pro"));
});

test("derechos solo con estado confirmado; past_due solo en gracia; vencidos se retiran", () => {
  const e = resolveEntitlements("starter", [
    { key: "ai_tutor", status: "active", quantity: 1, periodEnd: now + 10 },
    { key: "tool_labs", status: "incomplete", quantity: 1, periodEnd: now + 10 },
    { key: "ai_simulator", status: "past_due", quantity: 1, periodEnd: now + 10, graceUntil: now - 1 },
    { key: "route_customer_success", status: "active", quantity: 1, periodEnd: now - 1 },
    { key: "technical_teams", status: "trialing", quantity: 7, periodEnd: now + 10 },
  ], now, ready);
  assert.deepEqual([...e.keys()].sort(), ["ai_tutor", "technical_teams"]);
  assert.equal(e.get("technical_teams").seats, 7);
  const pro = resolveEntitlements("pro", [], now, ready);
  assert.ok(pro.has("ai_tutor") && pro.has("route_customer_success"));
  assert.equal(resolveEntitlements("pro", [], now, {}).size, 0, "sin readiness no hay inclusión");
});

test("cambios: precios existentes congelados, bajas al fin de periodo, solo se cobra lo agregado", () => {
  const current = [{ key: "ai_tutor", stripeItemId: "si_1", priceId: "price_old", quantity: 1 }, { key: "technical_teams", stripeItemId: "si_2", priceId: "price_t", quantity: 10 }];
  assert.throws(() => planChange("starter", current, [{ key: "ai_tutor", quantity: 1 }, { key: "technical_teams", quantity: 10 }, { key: "technical_essential", quantity: 1 }], ready), /NOT_SELLABLE/);
  const ops = planChange("starter", current, [{ key: "ai_tutor", quantity: 1 }, { key: "technical_teams", quantity: 6 }, { key: "route_customer_success", quantity: 1 }], ready);
  assert.deepEqual(ops.map(o => o.op), ["keep", "seats_down", "add"]);
  assert.equal(ops[1].effective, "period_end");
  assert.ok(!ops.some(o => "priceId" in o), "nunca re-precia ítems existentes");
  const cancel = planChange("starter", current, [], ready);
  assert.ok(cancel.every(o => o.op === "remove" && o.effective === "period_end"));
  assert.throws(() => planChange("starter", [], [{ key: "ai_tutor", quantity: 1 }], {}), /NOT_SELLABLE/);
});

test("Stripe: solo Test Mode salvo aprobación explícita del owner", () => {
  assert.equal(assertCommercialStripeMode("sk_test_x", {}), "test");
  assert.throws(() => assertCommercialStripeMode("sk_live_x", {}), /LIVE_NOT_APPROVED/);
  assert.throws(() => assertCommercialStripeMode("sk_live_x", { GARCILOGA_COMMERCIAL_LIVE_APPROVED: "1" }), /LIVE_NOT_APPROVED/);
  assert.throws(() => assertCommercialStripeMode(undefined, {}), /STRIPE_NOT_CONFIGURED/);
  assert.equal(stripeLookupKey("ai_tutor"), "gc_ai_tutor_month");
});


test("Service 360° is contractual and never offered through the modular checkout", () => {
  const service = catalogItem("service_360");
  assert.equal(service.billing, "contract");
  assert.equal(service.priceCents, null);
  assert.equal(sellableNow(service, ready), false);
  assert.equal(resolveEntitlements("enterprise", [], now).has(service.key), false);
  const contract = { key: service.key, status: "active", quantity: 12, periodEnd: now + 600 };
  assert.deepEqual(resolveEntitlements("enterprise", [contract], now).get(service.key), { seats: 12, sources: [service.key] });
  assert.equal(resolveEntitlements("enterprise", [{ ...contract, periodEnd: now }], now).has(service.key), false);
});
