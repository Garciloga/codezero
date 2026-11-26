import test from "node:test";
import {
  buildProductionEvents, buildReversalEvents, computeConsumption,
  kitQuantityFromBaseUnits, kitQuantityToBaseUnits,
  validateAvailability, validateKitDefinition,
} from "../lib/inventory/kits.mjs";

const P1 = "11111111-1111-4111-8111-111111111111";
const P2 = "22222222-2222-4222-8222-222222222222";
const OUT = "33333333-3333-4333-8333-333333333333";
const LOC = "44444444-4444-4444-8444-444444444444";
const PROD_ID = "55555555-5555-4555-8555-555555555555";

function kit(over = {}) {
  return {
    name: "Kit de limpieza",
    lines: [
      { productId: P1, quantity: 2, unit: "pieza", unitScale: 0, lotId: null },
      { productId: P2, quantity: 500, unit: "ml", unitScale: 0, lotId: null },
    ],
    ...over,
  };
}
function eq(a, b) { if (a !== b) throw new Error("expected " + b + " got " + a); }
function throws(fn, msg) { try { fn(); } catch (e) { if (String(e.message).includes(msg)) return; throw e; } throw new Error("expected error: " + msg); }

test("valid kit definition is accepted and trimmed", () => {
  const d = validateKitDefinition(kit({ name: "  Kit A  " }));
  eq(d.name, "Kit A"); eq(d.lines.length, 2); eq(d.output, null);
});
test("kit rejects duplicate product lines", () => {
  throws(() => validateKitDefinition(kit({ lines: [
    { productId: P1, quantity: 1, unit: "pieza", unitScale: 0 },
    { productId: P1, quantity: 1, unit: "pieza", unitScale: 0 },
  ] })), "repetido");
});
test("kit rejects empty lines, bad quantity and bad unit scale", () => {
  throws(() => validateKitDefinition(kit({ lines: [] })), "entre 1 y 100");
  throws(() => validateKitDefinition(kit({ lines: [{ productId: P1, quantity: 0, unit: "pieza", unitScale: 0 }] })), "inválida");
  throws(() => validateKitDefinition(kit({ lines: [{ productId: P1, quantity: 1, unit: "pieza", unitScale: 7 }] })), "decimales");
});
test("kit rejects any price or cost field", () => {
  throws(() => validateKitDefinition({ ...kit(), price: 100 }), "precios");
  throws(() => validateKitDefinition(kit({ lines: [{ productId: P1, quantity: 1, unit: "pieza", unitScale: 0, unit_cost: 5 }] })), "precios");
});
test("kit output cannot also be a component", () => {
  throws(() => validateKitDefinition({ ...kit(), outputProductId: P1, outputQuantity: 1 }), "también un componente");
});
test("consumption scales exactly per kit and overflows safely", () => {
  const c = computeConsumption(validateKitDefinition(kit()).lines, 3);
  eq(c[0].total, 6); eq(c[1].total, 1500); eq(c[0].perKit, 2);
  throws(() => computeConsumption([{ productId: P1, quantity: Number.MAX_SAFE_INTEGER, unit: "u", unitScale: 0, lotId: null }], 2), "demasiado grande");
});
test("availability passes when stock suffices and lists shortages otherwise", () => {
  const c = computeConsumption(validateKitDefinition(kit()).lines, 2);
  const balances = [
    { productId: P1, locationId: LOC, lotId: null, available: 4 },
    { productId: P2, locationId: LOC, lotId: null, available: 1000 },
  ];
  eq(validateAvailability(c, balances, LOC).ok, true);
  const short = validateAvailability(c, [{ productId: P1, locationId: LOC, lotId: null, available: 3 }, balances[1]], LOC);
  eq(short.ok, false); eq(short.shortages[0].productId, P1); eq(short.shortages[0].required, 4); eq(short.shortages[0].available, 3);
});
test("availability sums across lots unless a lot is pinned", () => {
  const c = computeConsumption(validateKitDefinition(kit()).lines, 1);
  const balances = [
    { productId: P1, locationId: LOC, lotId: "66666666-6666-4666-8666-666666666666", available: 1 },
    { productId: P1, locationId: LOC, lotId: "77777777-7777-4777-8777-777777777777", available: 1 },
    { productId: P2, locationId: LOC, lotId: null, available: 500 },
  ];
  eq(validateAvailability(c, balances, LOC).ok, true);
});
test("production events consume components and receive the output", () => {
  const def = validateKitDefinition({ ...kit(), outputProductId: OUT, outputQuantity: 1 });
  const events = buildProductionEvents({ productionId: PROD_ID, locationId: LOC, lines: def.lines, kitQuantity: 2, output: def.output, reason: "armado de kits" });
  eq(events.length, 3);
  eq(events[0].kind, "production"); eq(events[0].quantity, 4); eq(events[0].referenceId, PROD_ID);
  eq(events[1].quantity, 1000);
  eq(events[2].kind, "receive"); eq(events[2].productId, OUT); eq(events[2].quantity, 2);
});
test("production events without output have only component events", () => {
  const events = buildProductionEvents({ productionId: PROD_ID, locationId: LOC, lines: validateKitDefinition(kit()).lines, kitQuantity: 1, output: null, reason: "consumo interno" });
  eq(events.length, 2);
  if (events.some((e) => e.kind === "receive")) throw new Error("no output expected");
});
test("reversal restores components and removes the output without deleting history", () => {
  const production = {
    id: PROD_ID, status: "produced", locationId: LOC, reason: "armado de kits",
    consumption: computeConsumption(validateKitDefinition(kit()).lines, 2),
    output: { productId: OUT, quantity: 2, lotId: null },
  };
  const events = buildReversalEvents(production);
  eq(events.length, 3);
  eq(events[0].kind, "kit_reversal"); eq(events[0].quantity, 4); eq(events[0].referenceId, PROD_ID);
  eq(events[2].kind, "adjust_out"); eq(events[2].productId, OUT); eq(events[2].quantity, 2);
  if (!events[0].reason.includes(PROD_ID)) throw new Error("reversal must cite the production");
});
test("only a produced production can be reversed", () => {
  throws(() => buildReversalEvents({ id: PROD_ID, status: "reversed", locationId: LOC, reason: "x", consumption: [{ productId: P1, lotId: null, total: 1 }] }), "Solo se puede revertir");
});
test("exact decimal conversion matches lots.mjs semantics", () => {
  eq(kitQuantityToBaseUnits("1.25", 3), 1250);
  eq(kitQuantityToBaseUnits("2", 0), 2);
  eq(kitQuantityFromBaseUnits(1250, 3), "1.25");
  throws(() => kitQuantityToBaseUnits("1.2345", 3), "Máximo 3 decimales");
  throws(() => kitQuantityToBaseUnits("0", 0), "mayor que cero");
});
