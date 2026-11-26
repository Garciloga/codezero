// Pure kit/recipe model for Inventory 360 (Bloque 3, Frente 5).
// No prices, no costs, no Stripe: a kit is only quantities and units.
// The server revalidates everything (migration inventory_360_kits + RPCs
// inventory_kit_produce / inventory_kit_reverse) and applies consumption
// transactionally; this module validates the definition, computes the
// consumption per component and builds the event descriptors the client
// sends. Quantities are integers in the configured smallest base unit.
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const isId = (v) => typeof v === "string" && UUID.test(v);
const MAX_LINES = 100;
const FORBIDDEN_PRICE_KEYS = new Set(["price", "cost", "unit_price", "unit_cost", "price_minor", "cost_minor", "currency", "amount"]);

/** "1.25" with scale 3 -> 1250 base units. Exact string arithmetic; never floats.
 * Same algorithm as lib/inventory/lots.mjs:toBaseUnits, duplicated here so this
 * module stays standalone (no import) in staging tests. */
function kitQuantityToBaseUnits(text, scale) {
  if (!Number.isInteger(scale) || scale < 0 || scale > 6) throw Error("Unidad inválida.");
  const v = typeof text === "string" ? text.trim().replace(",", ".") : "";
  const m = /^(\d+)(?:\.(\d+))?$/.exec(v);
  if (!m) throw Error("Cantidad inválida.");
  const frac = m[2] ?? "";
  if (frac.length > scale) throw Error(scale === 0 ? "Esta unidad no admite decimales." : "Máximo " + scale + " decimales para esta unidad.");
  const digits = (m[1] + frac.padEnd(scale, "0")).replace(/^0+(?=\d)/, "");
  const n = Number(digits);
  if (!Number.isSafeInteger(n)) throw Error("Cantidad demasiado grande.");
  if (n < 1) throw Error("La cantidad debe ser mayor que cero.");
  return n;
}
function kitQuantityFromBaseUnits(n, scale) {
  if (!Number.isSafeInteger(n) || n < 0 || !Number.isInteger(scale) || scale < 0 || scale > 6) return "—";
  if (scale === 0) return String(n);
  const s = String(n).padStart(scale + 1, "0");
  const frac = s.slice(-scale).replace(/0+$/, "");
  return s.slice(0, -scale) + (frac ? "." + frac : "");
}

function validateKitLine(line, index) {
  const label = "Componente " + (index + 1);
  if (!line || typeof line !== "object" || Array.isArray(line)) throw new Error(label + ": inválido.");
  for (const k of Object.keys(line)) if (FORBIDDEN_PRICE_KEYS.has(k)) throw new Error(label + ": los kits no llevan precios ni costos.");
  if (!isId(line.productId)) throw new Error(label + ": producto inválido.");
  if (!Number.isSafeInteger(line.quantity) || line.quantity < 1) throw new Error(label + ": cantidad en unidad base inválida.");
  if (typeof line.unit !== "string" || !line.unit.trim() || line.unit.trim().length > 32) throw new Error(label + ": unidad inválida.");
  if (!Number.isInteger(line.unitScale) || line.unitScale < 0 || line.unitScale > 6) throw new Error(label + ": decimales de unidad inválidos.");
  if (line.lotId !== undefined && line.lotId !== null && !isId(line.lotId)) throw new Error(label + ": lote inválido.");
  return { productId: line.productId, quantity: line.quantity, unit: line.unit.trim(), unitScale: line.unitScale, lotId: line.lotId ?? null };
}

/** Validate a kit/recipe definition. A new version is a new definition: versions are immutable. */
function validateKitDefinition(def) {
  if (!def || typeof def !== "object" || Array.isArray(def)) throw new Error("Kit inválido.");
  for (const k of Object.keys(def)) if (FORBIDDEN_PRICE_KEYS.has(k)) throw new Error("Los kits no llevan precios ni costos.");
  if (typeof def.name !== "string" || !def.name.trim() || def.name.trim().length > 160) throw new Error("Nombre del kit: requerido (máximo 160 caracteres).");
  if (def.description !== undefined && def.description !== null && (typeof def.description !== "string" || def.description.length > 500))
    throw new Error("Descripción: máximo 500 caracteres.");
  if (!Array.isArray(def.lines) || def.lines.length < 1 || def.lines.length > MAX_LINES)
    throw new Error("El kit necesita entre 1 y " + MAX_LINES + " componentes.");
  const seen = new Set();
  const lines = def.lines.map((l, i) => {
    const clean = validateKitLine(l, i);
    if (seen.has(clean.productId)) throw new Error("Producto repetido en el kit: cada componente aparece una sola vez por versión.");
    seen.add(clean.productId);
    return clean;
  });
  let output = null;
  if (def.outputProductId !== undefined && def.outputProductId !== null) {
    if (!isId(def.outputProductId)) throw new Error("Producto resultante: identificador inválido.");
    if (seen.has(def.outputProductId)) throw new Error("El producto resultante no puede ser también un componente.");
    if (!Number.isSafeInteger(def.outputQuantity) || def.outputQuantity < 1) throw new Error("Cantidad resultante: entero mayor que cero.");
    if (def.outputUnitScale !== undefined && (!Number.isInteger(def.outputUnitScale) || def.outputUnitScale < 0 || def.outputUnitScale > 6))
      throw new Error("Decimales del producto resultante inválidos.");
    output = { productId: def.outputProductId, quantity: def.outputQuantity, unitScale: def.outputUnitScale ?? 0 };
  }
  return { name: def.name.trim(), description: def.description?.trim() || null, lines, output };
}

/** Total consumption per component for producing `kitQuantity` kits. Exact integers; overflow throws. */
function computeConsumption(lines, kitQuantity) {
  if (!Array.isArray(lines) || lines.length < 1) throw new Error("Kit sin componentes.");
  if (!Number.isSafeInteger(kitQuantity) || kitQuantity < 1) throw new Error("Cantidad de kits: entero mayor que cero.");
  return lines.map((l) => {
    const total = l.quantity * kitQuantity;
    if (!Number.isSafeInteger(total) || total < 1) throw new Error("Consumo demasiado grande.");
    return { productId: l.productId, lotId: l.lotId ?? null, unit: l.unit, unitScale: l.unitScale, perKit: l.quantity, total };
  });
}

/**
 * Validate stock availability per component.
 * balances: array of {productId, locationId, lotId|null, available} for the production location.
 * A line with a lotId checks that lot only; otherwise available sums across lots at the location.
 * Returns {ok, shortages:[{productId, lotId, required, available}]}.
 */
function validateAvailability(consumption, balances, locationId) {
  if (!Array.isArray(consumption) || !Array.isArray(balances) || !isId(locationId)) throw new Error("Validación de existencias inválida.");
  const shortages = [];
  for (const c of consumption) {
    const available = balances
      .filter((b) => b.productId === c.productId && b.locationId === locationId && (c.lotId ? b.lotId === c.lotId : true))
      .reduce((sum, b) => sum + (Number.isSafeInteger(b.available) && b.available >= 0 ? b.available : 0), 0);
    if (c.total > available) shortages.push({ productId: c.productId, lotId: c.lotId ?? null, required: c.total, available });
  }
  return { ok: shortages.length === 0, shortages };
}

/**
 * Event descriptors for one production. Component events are kind "production"
 * (negative in the ledger, reference_id = production id); the optional output
 * is a plain "receive" event. The server inserts them in one transaction and
 * rejects the whole production when any component is short.
 */
function buildProductionEvents({ productionId, locationId, lines, kitQuantity, output, reason }) {
  if (!isId(productionId) || !isId(locationId)) throw new Error("Producción inválida.");
  if (!Number.isSafeInteger(kitQuantity) || kitQuantity < 1) throw new Error("Cantidad de kits: entero mayor que cero.");
  if (typeof reason !== "string" || !reason.trim() || reason.trim().length > 500) throw new Error("Motivo: requerido (máximo 500 caracteres).");
  const consumption = computeConsumption(lines, kitQuantity);
  const events = consumption.map((c) => ({
    kind: "production", productId: c.productId, locationId, lotId: c.lotId,
    quantity: c.total, referenceId: productionId, reason: reason.trim(),
  }));
  if (output) {
    const outQty = output.quantity * kitQuantity;
    if (!Number.isSafeInteger(outQty) || outQty < 1) throw new Error("Cantidad resultante demasiado grande.");
    events.push({ kind: "receive", productId: output.productId, locationId, lotId: output.lotId ?? null, quantity: outQty, referenceId: null, reason: reason.trim() });
  }
  return events;
}

/**
 * Reversal of a production: each consumed component comes back as kind
 * "kit_reversal" (positive, reference_id = production id); the produced
 * output is removed with an explicit "adjust_out" citing the reversal.
 * A reversal never deletes history: it appends compensating events.
 */
function buildReversalEvents(production) {
  if (!production || typeof production !== "object") throw new Error("Producción inválida.");
  if (production.status !== "produced") throw new Error("Solo se puede revertir una producción confirmada.");
  if (!isId(production.id) || !isId(production.locationId)) throw new Error("Producción inválida.");
  if (!Array.isArray(production.consumption) || production.consumption.length < 1) throw new Error("Producción sin consumo registrado.");
  if (typeof production.reason !== "string" || !production.reason.trim()) throw new Error("Motivo de reversión requerido.");
  const reason = "Reversión de producción " + production.id + ": " + production.reason.trim();
  const events = production.consumption.map((c) => {
    if (!isId(c.productId) || !Number.isSafeInteger(c.total) || c.total < 1) throw new Error("Consumo de producción inválido.");
    return { kind: "kit_reversal", productId: c.productId, locationId: production.locationId, lotId: c.lotId ?? null, quantity: c.total, referenceId: production.id, reason };
  });
  if (production.output) {
    if (!isId(production.output.productId) || !Number.isSafeInteger(production.output.quantity) || production.output.quantity < 1)
      throw new Error("Producto resultante de la producción inválido.");
    events.push({ kind: "adjust_out", productId: production.output.productId, locationId: production.locationId, lotId: production.output.lotId ?? null, quantity: production.output.quantity, referenceId: null, reason });
  }
  return events;
}

export { kitQuantityToBaseUnits, kitQuantityFromBaseUnits, validateKitDefinition, validateKitLine, computeConsumption, validateAvailability, buildProductionEvents, buildReversalEvents, MAX_LINES };
