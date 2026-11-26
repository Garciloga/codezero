import test from "node:test";
import { createCsvImportTransport, createCsvExportTransport, newRequestId } from "../lib/inventory/csv-transport.mjs";

const ORG = "12345678-1234-1234-1234-123456789abc";
const REQ = "12345678-1234-1234-1234-123456789abd";
const BATCH = "12345678-1234-1234-1234-123456789abe";
const PRODUCTS = "sku,name,category,barcode,unit,unit_scale,tracks_lots\r\nPAPEL-A4,Papel bond A4,Papelería,7501234567890,pieza,0,false\r\n";

function eq(a, b) { if (a !== b) throw Error(`expected ${JSON.stringify(b)} got ${JSON.stringify(a)}`); }

test("newRequestId genera UUID", () => {
  eq(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(newRequestId()), true);
});

test("simulate: con errores locales no llama al servidor", async () => {
  const t = createCsvImportTransport(async () => { throw Error("unexpected call"); }, ORG);
  const r = await t.simulate({ template: "products", csvText: "sku,name\nA\n", requestId: REQ });
  eq(r.ok, true);
  eq(r.canApply, false);
  eq(r.batchId, null);
});

test("simulate: archivo válido llama a la RPC con filas y hash, y devuelve el lote", async () => {
  let call;
  const t = createCsvImportTransport(async (n, p) => {
    call = { n, p };
    return { data: { batch_id: BATCH, total_rows: 1, error_count: 0, errors: [], can_apply: true } };
  }, ORG);
  const r = await t.simulate({ template: "products", csvText: PRODUCTS, requestId: REQ });
  eq(r.ok, true);
  eq(call.n, "inventory_csv_import_simulate");
  eq(call.p.p_request, REQ);
  eq(call.p.p_template, "products");
  eq(call.p.p_rows[0].sku, "PAPEL-A4");
  eq(/^[0-9a-f]{64}$/.test(call.p.p_content_hash), true);
  eq(r.batchId, BATCH);
  eq(r.canApply, true);
});

test("simulate: error 42501 se traduce sin exponer el mensaje del servidor", async () => {
  const t = createCsvImportTransport(async () => ({ error: { code: "42501", message: "internal detail" } }), ORG);
  const r = await t.simulate({ template: "products", csvText: PRODUCTS, requestId: REQ });
  eq(r.ok, false);
  eq(r.message, "No tienes permiso para esta operación de inventario.");
});

test("simulate: respuesta del servidor sin batch_id falla cerrado", async () => {
  const t = createCsvImportTransport(async () => ({ data: { can_apply: true, errors: [] } }), ORG);
  eq((await t.simulate({ template: "products", csvText: PRODUCTS, requestId: REQ })).ok, false);
});

test("apply: reintento con el mismo requestId llama a la RPC y confirma filas", async () => {
  let call;
  const t = createCsvImportTransport(async (n, p) => {
    call = { n, p };
    return { data: { ok: true, applied_rows: 1, batch_id: BATCH } };
  }, ORG);
  const r = await t.apply({ requestId: REQ });
  eq(r.ok, true);
  eq(r.appliedRows, 1);
  eq(call.n, "inventory_csv_import_apply");
  eq(call.p.p_request, REQ);
});

test("apply: requestId inválido no llama al servidor", async () => {
  const t = createCsvImportTransport(async () => { throw Error("unexpected call"); }, ORG);
  eq((await t.apply({ requestId: "bad" })).ok, false);
});

test("requestExport: verifica el hash antes de entregar el CSV", async () => {
  const csv = "\uFEFF\"sku\"\r\n\"A\"\r\n";
  const { sha256Hex } = await import("../lib/inventory/csv-export.mjs");
  const hash = await sha256Hex(csv);
  const t = createCsvExportTransport(async (n, p) => {
    eq(n, "inventory_export_request");
    eq(p.p_kind, "movements");
    return { data: { export_id: BATCH, csv_text: csv, file_hash: hash, file_name: "inventario-movements-2026-11-26.csv", row_count: 1, include_costs: false, rows: [], generated_at: "2026-11-26T10:00:00Z" } };
  }, ORG);
  const r = await t.requestExport({ kind: "movements", scope: "operations", from: "2026-11-01", to: "2026-11-30" });
  eq(r.ok, true);
  eq(r.csvText, csv);
  eq(r.includeCosts, false);
});

test("requestExport: hash distinto al auditado falla cerrado", async () => {
  const t = createCsvExportTransport(async () => ({
    data: { export_id: BATCH, csv_text: "x", file_hash: "0".repeat(64), file_name: "f.csv", row_count: 1, include_costs: false, rows: [] },
  }), ORG);
  const r = await t.requestExport({ kind: "products", scope: "operations" });
  eq(r.ok, false);
  eq(r.message, "El archivo recibido no coincide con su registro de auditoría.");
});

test("requestExport: filtros inválidos no llaman al servidor", async () => {
  const t = createCsvExportTransport(async () => { throw Error("unexpected call"); }, ORG);
  eq((await t.requestExport({ kind: "movements", scope: "operations" })).ok, false);
});

test("readExportAudit: pagina con cursor y valida la respuesta", async () => {
  const item = { id: BATCH, kind: "movements", actor_name: "Ana", filters: {}, row_count: 3, file_hash: "a".repeat(64), file_name: "f.csv", include_costs: false, created_at: "2026-11-26T10:00:00Z" };
  const t = createCsvExportTransport(async (n, p) => {
    eq(n, "inventory_export_page");
    eq(p.p_limit, 50);
    return { data: { items: [item], next_cursor: BATCH } };
  }, ORG);
  const r = await t.readExportAudit(null, 50);
  eq(r.items.length, 1);
  eq(r.nextCursor, BATCH);
});

test("readExportAudit: respuesta sin id válido lanza error", async () => {
  const t = createCsvExportTransport(async () => ({ data: { items: [{ id: "bad" }], next_cursor: null } }), ORG);
  let thrown = false;
  try { await t.readExportAudit(null, 50); } catch { thrown = true; }
  eq(thrown, true);
});
