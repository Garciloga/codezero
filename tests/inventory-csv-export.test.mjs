import test from "node:test";
import {
  validateExportFilters, exportFileName, buildInventoryCsv, sha256Hex,
  verifyExportHash, inventoryExportPdfBlocks, MAX_EXPORT_ROWS,
} from "../lib/inventory/csv-export.mjs";

function eq(a, b) { if (a !== b) throw Error(`expected ${JSON.stringify(b)} got ${JSON.stringify(a)}`); }
function fails(fn) { try { fn(); } catch { return true; } return false; }

const PRODUCT_ROW = { sku: "PAPEL-A4", name: "Papel bond A4", category: "Papelería", barcode: "7501", unit: "pieza", unit_scale: 0, tracks_lots: false, active: true };
const MOVEMENT_ROW = { recorded_at: "2026-11-26T10:00:00Z", effective_at: "2026-11-26T00:00:00Z", sku: "PAPEL-A4", product_name: "Papel bond A4", location_code: "ALM-CENTRO", kind: "receive", quantity: 100, unit: "pieza", lot_code: "", reason: "Recepción", actor_name: "Ana" };
const PURCHASE_ROW = { order_id: "12345678-1234-1234-1234-123456789abc", status: "approved", supplier_name: "Papelería SA", location_code: "ALM-CENTRO", currency: "MXN", sku: "PAPEL-A4", product_name: "Papel bond A4", quantity: 50, unit_cost_minor: 12500 };

test("filtros válidos de movimientos con periodo obligatorio", () => {
  const f = validateExportFilters({ kind: "movements", scope: "operations", from: "2026-11-01", to: "2026-11-30" });
  eq(f.kind, "movements");
  eq(f.locationId, null);
});

test("movimientos sin periodo se rechazan; productos sin periodo se aceptan", () => {
  eq(fails(() => validateExportFilters({ kind: "movements", scope: "operations" })), true);
  eq(validateExportFilters({ kind: "products", scope: "operations" }).kind, "products");
});

test("periodo invertido, mayor a 366 días y fechas inválidas se rechazan", () => {
  eq(fails(() => validateExportFilters({ kind: "movements", scope: "operations", from: "2026-11-30", to: "2026-11-01" })), true);
  eq(fails(() => validateExportFilters({ kind: "movements", scope: "operations", from: "2025-01-01", to: "2026-11-30" })), true);
  eq(fails(() => validateExportFilters({ kind: "movements", scope: "operations", from: "30-11-2026", to: "2026-11-30" })), true);
});

test("tipo, scope y UUID inválidos se rechazan", () => {
  eq(fails(() => validateExportFilters({ kind: "assets", scope: "operations", from: "2026-11-01", to: "2026-11-30" })), true);
  eq(fails(() => validateExportFilters({ kind: "movements", scope: "assets", from: "2026-11-01", to: "2026-11-30" })), true);
  eq(fails(() => validateExportFilters({ kind: "movements", scope: "operations", locationId: "no-uuid", from: "2026-11-01", to: "2026-11-30" })), true);
});

test("nombre de archivo seguro con fecha", () => {
  eq(exportFileName("movements", new Date("2026-11-26T00:00:00Z")), "inventario-movements-2026-11-26.csv");
  eq(fails(() => exportFileName("../x")), true);
});

test("CSV de productos: BOM, encabezado y fila", () => {
  const csv = buildInventoryCsv("products", [PRODUCT_ROW]);
  eq(csv.charCodeAt(0), 0xFEFF);
  eq(csv.split("\r\n")[0].replace(/^\uFEFF/, "").replace(/"/g, ""), "sku,name,category,barcode,unit,unit_scale,tracks_lots,active");
  eq(csv.includes("PAPEL-A4"), true);
});

test("celda que parece fórmula se vuelve inerte (inyección de hoja de cálculo)", () => {
  const csv = buildInventoryCsv("products", [{ ...PRODUCT_ROW, name: "=2+2" }]);
  eq(csv.includes("\"'=2+2\""), true);
  const csv2 = buildInventoryCsv("movements", [{ ...MOVEMENT_ROW, reason: "@cmd" }]);
  eq(csv2.includes("\"'@cmd\""), true);
});

test("compras sin permiso de costos omite la columna; con permiso la incluye", () => {
  const noCost = buildInventoryCsv("purchases", [PURCHASE_ROW], { includeCosts: false });
  eq(noCost.includes("unit_cost_minor"), false);
  eq(noCost.includes("12500"), false);
  const withCost = buildInventoryCsv("purchases", [PURCHASE_ROW], { includeCosts: true });
  eq(withCost.includes("unit_cost_minor"), true);
  eq(withCost.includes("12500"), true);
});

test("más de 500 filas se rechaza", () => {
  const rows = Array.from({ length: MAX_EXPORT_ROWS + 1 }, () => PRODUCT_ROW);
  eq(fails(() => buildInventoryCsv("products", rows)), true);
});

test("SHA-256 coincide con el vector conocido y la verificación del hash", async () => {
  eq(await sha256Hex("abc"), "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
  const csv = buildInventoryCsv("products", [PRODUCT_ROW]);
  const hash = await sha256Hex(csv);
  eq(await verifyExportHash(csv, hash), true);
  eq(await verifyExportHash(csv + "x", hash), false);
  eq(await verifyExportHash(csv, "no-es-hash"), false);
});

test("bloques PDF: portada con hash y filtros, una línea por fila", () => {
  const blocks = inventoryExportPdfBlocks(
    { kind: "movements", file_name: "inventario-movements-2026-11-26.csv", file_hash: "a".repeat(64), generated_at: "2026-11-26T10:00:00Z", filters: { from: "2026-11-01", to: "2026-11-30", locationId: null, categoryId: null } },
    [MOVEMENT_ROW], { includeCosts: false });
  eq(blocks[0].text.includes("Movimientos"), true);
  eq(blocks.some((b) => b.text.includes("a".repeat(64))), true);
  eq(blocks.some((b) => b.text.includes("PAPEL-A4")), true);
  eq(blocks.some((b) => b.text.includes("Costos incluidos: no")), true);
});
