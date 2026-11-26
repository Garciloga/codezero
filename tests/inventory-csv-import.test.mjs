import test from "node:test";
import {
  parseCsvText, detectDelimiter, simulateCsvImport, buildCsvTemplate,
  normalizeCsvForHash, MAX_CSV_IMPORT_ROWS,
} from "../lib/inventory/csv-import.mjs";

function eq(a, b) { if (a !== b) throw Error(`expected ${JSON.stringify(b)} got ${JSON.stringify(a)}`); }
function hasError(sim, code) { return sim.errors.some((e) => e.code === code); }

const PRODUCTS = "sku,name,category,barcode,unit,unit_scale,tracks_lots\r\nPAPEL-A4,Papel bond A4,Papelería,7501234567890,pieza,0,false\r\n";
const STOCK = "sku,location_code,lot_code,kind,quantity,reason,effective_date\r\nPAPEL-A4,ALM-CENTRO,,receive,100,Recepción de proveedor,2026-11-26\r\n";

test("parser respeta comillas, comas internas y saltos CRLF", () => {
  const rows = parseCsvText('a,b\r\n"con, coma","con ""comillas"""\r\n');
  eq(rows.length, 2);
  eq(rows[1][0], "con, coma");
  eq(rows[1][1], 'con "comillas"');
});

test("parser con punto y coma separa por punto y coma", () => {
  const rows = parseCsvText("a;b\r\n1;2\r\n", ";");
  eq(rows[1][1], "2");
});

test("detectDelimiter distingue coma de punto y coma", () => {
  eq(detectDelimiter("sku;name;category"), ";");
  eq(detectDelimiter("sku,name,category"), ",");
});

test("BOM inicial no contamina el encabezado", () => {
  const sim = simulateCsvImport("\uFEFF" + PRODUCTS, "products");
  eq(sim.canApply, true);
  eq(sim.validRows[0].sku, "PAPEL-A4");
});

test("simulación de productos válida: fila tipada y canApply", () => {
  const sim = simulateCsvImport(PRODUCTS, "products");
  eq(sim.canApply, true);
  eq(sim.summary.valid, 1);
  eq(sim.validRows[0].unit_scale, 0);
  eq(sim.validRows[0].tracks_lots, false);
});

test("simulación de movimientos válida con fecha efectiva", () => {
  const sim = simulateCsvImport(STOCK, "stock");
  eq(sim.canApply, true);
  eq(sim.validRows[0].kind, "receive");
  eq(sim.validRows[0].effective_date, "2026-11-26");
});

test("columnas en otro orden se reordenan por nombre", () => {
  const sim = simulateCsvImport("name,sku,category,unit,unit_scale,tracks_lots\nTóner,TON-1,Insumos,pieza,0,false\n", "products");
  eq(sim.canApply, true);
  eq(sim.validRows[0].sku, "TON-1");
});

test("columna desconocida y columna faltante se reportan con su fila", () => {
  const sim = simulateCsvImport("sku,name,precio\nA,Producto,10\n", "products");
  eq(sim.canApply, false);
  eq(hasError(sim, "UNKNOWN_COLUMN"), true);
  eq(hasError(sim, "MISSING_COLUMN"), true);
});

test("errores por fila: SKU vacío, kind inválido, cantidad no numérica, fecha mala", () => {
  const csv = "sku,location_code,lot_code,kind,quantity,reason,effective_date\n"
    + ",ALM,,receive,10,Falta SKU,\n"
    + "PAPEL-A4,ALM,,vender,10,Kind malo,\n"
    + "PAPEL-A4,ALM,,receive,mucha, Cantidad mala,\n"
    + "PAPEL-A4,ALM,,receive,10,Fecha mala,26-11-2026\n";
  const sim = simulateCsvImport(csv, "stock");
  eq(sim.canApply, false);
  eq(sim.summary.invalid, 4);
  eq(sim.errors[0].row, 2);
  for (const code of ["REQUIRED", "INVALID_KIND", "INVALID_DECIMAL", "INVALID_DATE"]) eq(hasError(sim, code), true);
});

test("unit_scale fuera de 0-6 y tracks_lots no booleano se rechazan", () => {
  const sim = simulateCsvImport("sku,name,category,barcode,unit,unit_scale,tracks_lots\nA,B,C,,pieza,9,quizas\n", "products");
  eq(hasError(sim, "INVALID_INTEGER"), true);
  eq(hasError(sim, "INVALID_BOOLEAN"), true);
});

test("límites: nombre mayor a 160 y motivo mayor a 500 se rechazan", () => {
  const sim = simulateCsvImport(`sku,name,category,barcode,unit,unit_scale,tracks_lots\nA,${"x".repeat(161)},C,,pieza,0,false\n`, "products");
  eq(hasError(sim, "TOO_LONG"), true);
  const sim2 = simulateCsvImport(`sku,location_code,lot_code,kind,quantity,reason,effective_date\nA,L,,receive,1,${"y".repeat(501)},\n`, "stock");
  eq(hasError(sim2, "TOO_LONG"), true);
});

test("archivo vacío y plantilla inválida fallan cerrado", () => {
  eq(simulateCsvImport("", "products").canApply, false);
  eq(simulateCsvImport("   \n", "stock").errors[0].code, "EMPTY_FILE");
  let thrown = false;
  try { simulateCsvImport(PRODUCTS, "nope"); } catch { thrown = true; }
  eq(thrown, true);
});

test("más de 1000 filas se rechaza sin validar fila por fila", () => {
  const body = Array.from({ length: MAX_CSV_IMPORT_ROWS + 1 }, () => "A,Prod,Cat,,pieza,0,false").join("\n");
  const sim = simulateCsvImport(`sku,name,category,barcode,unit,unit_scale,tracks_lots\n${body}\n`, "products");
  eq(hasError(sim, "TOO_MANY_ROWS"), true);
});

test("plantilla descargable trae encabezado exacto y ejemplo", () => {
  const tpl = buildCsvTemplate("products");
  eq(tpl.startsWith("\uFEFF"), true);
  eq(tpl.split("\r\n")[0].replace(/^\uFEFF/, ""), "sku,name,category,barcode,unit,unit_scale,tracks_lots");
  eq(buildCsvTemplate("stock").split("\r\n")[0].replace(/^\uFEFF/, ""), "sku,location_code,lot_code,kind,quantity,reason,effective_date");
});

test("normalización para hash: BOM y CRLF no cambian el contenido", () => {
  eq(normalizeCsvForHash("\uFEFFa,b\r\n1,2\r\n"), normalizeCsvForHash("a,b\n1,2\n"));
});
