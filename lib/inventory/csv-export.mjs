/**
 * Exportaciones auditadas de inventario — constructor CSV, filtros y PDF.
 *
 * Alcance (Bloque 3, frente 2; diseño §14, §24, criterio §32): exportación
 * filtrada y auditada. El servidor (`inventory_export_request`, migración
 * `TIMESTAMP_inventory_360_export_audit.sql`) construye el CSV, calcula su
 * hash SHA-256 y registra la exportación antes de devolverla; este módulo
 * solo valida filtros en cliente, verifica el hash recibido y genera el
 * resumen en PDF con el constructor sin dependencias de `lib/inventory/pdf.mjs`.
 *
 * Costos: las columnas de costo solo existen en la exportación de compras
 * (`purchases`) y solo se incluyen cuando el actor tiene permiso `view_cost`
 * en la ubicación (`inventory_can`). Sin ese permiso el servidor omite las
 * columnas y devuelve `include_costs: false`; la UI debe mostrarlo. No hay
 * valores comerciales en este módulo: el costo es el `unit_cost_minor`
 * registrado en la orden de compra, no un precio de venta.
 *
 * Tipos de exportación (v1): `products` (catálogo), `movements` (libro
 * mayor), `purchases` (órdenes y líneas, con costo si hay permiso). La
 * exportación de activos queda fuera de v1: su ficha y custodia viven en
 * varias tablas y su modelo de exportación se definirá con el frente de
 * auditoría patrimonial (Bloque 3, frente 3).
 */

export const EXPORT_KINDS = Object.freeze(["products", "movements", "purchases"]);
export const MAX_EXPORT_ROWS = 500;
export const MAX_EXPORT_RANGE_DAYS = 366;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function isValidDate(value) {
  if (!DATE_RE.test(value)) return false;
  const d = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}

function fail(message) { throw new Error(message); }

/**
 * Valida y normaliza filtros de exportación. `scope` es `operations` en v1
 * (los tres tipos son de Operations); `locationId`/`categoryId` son UUID o
 * null (null = todas las ubicaciones/categorías con permiso de lectura).
 * El periodo es obligatorio para `movements` y `purchases`, opcional para
 * `products` (foto del catálogo).
 */
export function validateExportFilters(input) {
  if (!input || typeof input !== "object" || Array.isArray(input)) fail("Filtros de exportación inválidos.");
  const { kind, scope, locationId = null, categoryId = null, from = null, to = null } = input;
  if (!EXPORT_KINDS.includes(kind)) fail("Tipo de exportación inválido.");
  if (scope !== "operations") fail("La exportación disponible es la de inventario comercial.");
  if (locationId !== null && !UUID_RE.test(locationId)) fail("Ubicación inválida.");
  if (categoryId !== null && !UUID_RE.test(categoryId)) fail("Categoría inválida.");
  if (from !== null && !isValidDate(from)) fail("Fecha inicial inválida: usa AAAA-MM-DD.");
  if (to !== null && !isValidDate(to)) fail("Fecha final inválida: usa AAAA-MM-DD.");
  if (from && to && from > to) fail("La fecha inicial no puede ser posterior a la final.");
  if (from && to) {
    const days = (Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86400000 + 1;
    if (days > MAX_EXPORT_RANGE_DAYS) fail(`El periodo no puede superar ${MAX_EXPORT_RANGE_DAYS} días.`);
  }
  if ((kind === "movements" || kind === "purchases") && (!from || !to)) {
    fail("El periodo (fecha inicial y final) es obligatorio para esta exportación.");
  }
  return { kind, scope, locationId, categoryId, from, to };
}

/** Nombre de archivo seguro: `inventario-<tipo>-<fecha>.csv`. */
export function exportFileName(kind, date = new Date()) {
  if (!EXPORT_KINDS.includes(kind)) throw new Error("Tipo de exportación inválido.");
  const stamp = date.toISOString().slice(0, 10);
  return `inventario-${kind}-${stamp}.csv`;
}

// CSV seguro para Excel: mismo criterio que `lib/crm-csv.ts` y
// `lib/support-report-csv.mjs` (celda que parece fórmula se vuelve inerte).
function csvCell(value) {
  const raw = value == null ? "" : String(value).replace(/\r\n?|\n/g, " ");
  const safe = /^[\s\uFEFF\u200B]*[=+@-]/.test(raw) ? "'" + raw : raw;
  return '"' + safe.replace(/"/g, '""') + '"';
}

const HEADERS = Object.freeze({
  products: Object.freeze(["sku", "name", "category", "barcode", "unit", "unit_scale", "tracks_lots", "active"]),
  movements: Object.freeze(["recorded_at", "effective_at", "sku", "product_name", "location_code", "kind", "quantity", "unit", "lot_code", "reason", "actor_name"]),
  purchases: Object.freeze(["order_id", "status", "supplier_name", "location_code", "currency", "sku", "product_name", "quantity", "unit_cost_minor"]),
});

function rowToCells(kind, row, includeCosts) {
  if (kind === "products") {
    return [row.sku, row.name, row.category, row.barcode ?? "", row.unit, row.unit_scale, row.tracks_lots, row.active];
  }
  if (kind === "movements") {
    return [row.recorded_at, row.effective_at, row.sku, row.product_name, row.location_code, row.kind,
      row.quantity, row.unit, row.lot_code ?? "", row.reason, row.actor_name];
  }
  const base = [row.order_id, row.status, row.supplier_name, row.location_code, row.currency,
    row.sku, row.product_name, row.quantity];
  // Sin permiso de costos el servidor no devuelve `unit_cost_minor`; la
  // columna se omite del archivo en vez de dejarla vacía (vacía parecería
  // costo cero, que es falso).
  return includeCosts ? [...base, row.unit_cost_minor] : base;
}

/**
 * Construye el CSV de exportación a partir de las filas que devolvió el
 * servidor. El servidor ya calculó el hash de este mismo texto; el cliente
 * lo verifica con `sha256Hex`. Límite: 500 filas por exportación.
 */
export function buildInventoryCsv(kind, rows, { includeCosts = false } = {}) {
  if (!EXPORT_KINDS.includes(kind)) throw new Error("Tipo de exportación inválido.");
  if (!Array.isArray(rows) || rows.length > MAX_EXPORT_ROWS) throw new Error("INVALID_EXPORT_ROWS");
  const headers = kind === "purchases" && !includeCosts
    ? HEADERS.purchases.slice(0, -1)
    : HEADERS[kind];
  const lines = [headers.map(csvCell).join(",")];
  for (const row of rows) lines.push(rowToCells(kind, row, includeCosts).map(csvCell).join(","));
  return "\uFEFF" + lines.join("\r\n") + "\r\n";
}

/** SHA-256 hex de un texto UTF-8 (WebCrypto; disponible en navegador y Node 19+). */
export async function sha256Hex(text) {
  const cryptoObj = globalThis.crypto;
  if (!cryptoObj?.subtle) throw new Error("SHA_256_UNAVAILABLE");
  const digest = await cryptoObj.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** Comprueba que el CSV descargado coincide con el hash auditado por el servidor. */
export async function verifyExportHash(csvText, expectedHash) {
  if (typeof expectedHash !== "string" || !/^[0-9a-f]{64}$/.test(expectedHash)) return false;
  return (await sha256Hex(csvText)) === expectedHash;
}

const KIND_LABELS = { products: "Catálogo de productos", movements: "Movimientos de existencias", purchases: "Órdenes de compra" };

/**
 * Bloques de texto para `buildPdf` (lib/inventory/pdf.mjs): portada de la
 * exportación con filtros, hash y conteo, más una línea por fila (máx. 500).
 * El PDF es un resumen auditable, no sustituye al CSV.
 */
export function inventoryExportPdfBlocks(meta, rows, { includeCosts = false } = {}) {
  if (!meta || !EXPORT_KINDS.includes(meta.kind)) throw new Error("Tipo de exportación inválido.");
  if (!Array.isArray(rows) || rows.length > MAX_EXPORT_ROWS) throw new Error("INVALID_EXPORT_ROWS");
  const blocks = [
    { text: `Exportación de inventario — ${KIND_LABELS[meta.kind]}`, size: 14, bold: true },
    { text: `Archivo: ${meta.file_name ?? exportFileName(meta.kind)}`, size: 10 },
    { text: `Filas: ${rows.length} · Generada: ${meta.generated_at ?? ""}`, size: 10 },
    { text: `Periodo: ${meta.filters?.from ?? "—"} a ${meta.filters?.to ?? "—"}`, size: 10 },
    { text: `Ubicación: ${meta.filters?.locationId ?? "todas"} · Categoría: ${meta.filters?.categoryId ?? "todas"}`, size: 10 },
    { text: `Costos incluidos: ${includeCosts ? "sí (permiso de costos)" : "no"}`, size: 10 },
    { text: `Hash SHA-256: ${meta.file_hash ?? "—"}`, size: 9, gap: 8 },
  ];
  for (const row of rows) {
    const line = meta.kind === "products"
      ? `${row.sku} — ${row.name} (${row.category})`
      : meta.kind === "movements"
        ? `${String(row.recorded_at ?? "").slice(0, 10)} ${row.kind} ${row.quantity} ${row.unit ?? ""} ${row.sku}`
        : `${row.order_id?.slice(0, 8) ?? ""} ${row.status} ${row.sku} x${row.quantity}${includeCosts ? ` costo ${row.unit_cost_minor ?? ""}` : ""}`;
    blocks.push({ text: line, size: 9 });
  }
  return blocks;
}
