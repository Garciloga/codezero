import test from "node:test";
// Verifies the exact kits-domain-patch.md fragment against the REAL
// lib/inventory/domain.mjs (patch applied at integration time in
// InventoryWorkspace/G3). The staging-only copy _test-deps/domain-patched.mjs
// is NOT integrated: this test runs against the module that ships.
import { replayStock } from "../lib/inventory/domain.mjs";

function s(id, kind, quantity, extra = {}) {
  return { tenant: "t", id, kind, quantity, sku: "sku", location: "A", lot: null, actor: "u", reason: "test", at: "2026-11-24T12:00:00Z", ...extra };
}
function eq(a, b) { if (a !== b) throw new Error("expected " + b + " got " + a); }
function throws(fn, msg) { try { fn(); } catch (e) { if (String(e.message).includes(msg)) return; throw e; } throw new Error("expected error: " + msg); }

test("patched replayStock: production consumes available stock", () => {
  const r = replayStock("t", [s("1", "receive", 100), s("2", "production", 30, { production: "prod-1" })]);
  eq(r.balances[0].physical, 70); eq(r.balances[0].available, 70);
});
test("patched replayStock: production cannot oversell reserved units", () => {
  throws(() => replayStock("t", [s("1", "receive", 10), s("2", "reserve", 8, { reservation: "r" }), s("3", "production", 3, { production: "prod-1" })]), "insufficient");
});
test("patched replayStock: kit_reversal restores consumed stock", () => {
  const r = replayStock("t", [s("1", "receive", 100), s("2", "production", 30, { production: "prod-1" }), s("3", "kit_reversal", 30, { production: "prod-1" })]);
  eq(r.balances[0].physical, 100);
});
test("patched replayStock: production and reversal require a production reference", () => {
  throws(() => replayStock("t", [s("1", "receive", 10), s("2", "production", 1)]), "production");
  throws(() => replayStock("t", [s("1", "receive", 10), s("2", "kit_reversal", 1)]), "production");
});
test("patched replayStock: pre-patch events still replay unchanged", () => {
  const r = replayStock("t", [s("1", "receive", 100), s("2", "sale", 30), s("3", "reserve", 10, { reservation: "r" })]);
  eq(r.balances[0].physical, 70); eq(r.balances[0].available, 60);
});
