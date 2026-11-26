/**
 * Importación CSV de inventario — parser, plantillas y validación por fila.
 *
 * Alcance (Bloque 3, frente 1; diseño §14, criterios §35): importación CSV con
 * simulación (dry-run), validación y errores por fila. La aplicación es
 * transaccional y todo o nada por lote (ver `csv-transport.mjs` y la migración
 * `TIMESTAMP_inventory_360_csv_import.sql`): si la simulación tiene un solo
 * error, el lote no se puede aplicar. No hay modo parcial en v1: una
 * aplicación parcial dejaría al libro mayor con la mitad de un archivo del
 * usuario sin que eso sea visible en el CSV original.
 *
 * Este módulo es puro y no toca red ni base de datos: el servidor revalida
 * cada fila contra el catálogo real (SKU, categoría, ubicación, lote,
 * existencias) en `inventory_csv_import_simulate`. El hash de contenido
 * (`contentHash`) liga la simulación con la aplicación: aplicar con otro
 * archivo es un conflicto, no una importación nueva.
 *
 * Plantillas (columnas exactas, en este orden):
 * - products: alta de productos. sku, name, category, barcode, unit,
 *   unit_scale, tracks_lots. `category` admite el nombre de la categoría o
 *   su UUID; el servidor la resuelve. Sin columna de precio/costo: el costo
 *   se registra en la orden de compra, no en el catálogo (ver diseño §14).
 * - stock: movimientos. sku, location_code, lot_code, kind, quantity,
 *   reason, effective_date. `kind` es uno de receive, sale, consume, waste,
 *   customer_return, supplier_return (los mismos de `lib/inventory/commands.mjs`).
 *   `location_code` es el `code` de `inventory_locations`. `lot_code` es
 *   opcional; el lote debe existir ya (se crea con «Registrar lote»): la
 *   importación no crea lotes. `effective_date` es opcional (AAAA-MM-DD).
 */

export const MAX_CSV_IMPORT_BYTES = 1024 * 1024;
export const MAX_CSV_IMPORT_ROWS = 1000;
export const MAX_CSV_IMPORT_ERRORS = 100;

export const CSV_IMPORT_TEMPLATES = Object.freeze({
  products: Object.freeze({
    label: "Alta de productos",
    columns: Object.freeze(["sku", "name", "category", "barcode", "unit", "unit_scale", "tracks_lots"]),
    required: Object.freeze(["sku", "name", "category", "unit", "unit_scale", "tracks_lots"]),
  }),
  stock: Object.freeze({
    label: "Movimientos de existencias",
    columns: Object.freeze(["sku", "location_code", "lot_code", "kind", "quantity", "reason", "effective_date"]),
    required: Object.freeze(["sku", "location_code", "kind", "quantity", "reason"]),
  }),
});

export const STOCK_KINDS = Object.freeze([
  "receive", "sale", "consume", "waste", "customer_return", "supplier_return",
]);

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const DECIMAL_RE = /^\d+(\.\d{1,6})?$/;
const BOOLEAN_WORDS = new Map([
  ["true", true], ["false", false],
  ["sí", true], ["si", true], ["no", false],
  ["1", true], ["0", false],
]);

function isValidDate(value) {
  const m = DATE_RE.exec(value);
  if (!m) return false;
  const d = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}

/** Detecta el delimitador en la línea de encabezado: `;` si domina, `,` si no. */
export function detectDelimiter(headerLine) {
  const semis = (headerLine.match(/;/g) ?? []).length;
  const commas = (headerLine.match(/,/g) ?? []).length;
  return semis > commas ? ";" : ",";
}

/**
 * Parser CSV mínimo (RFC 4180): comillas, `""` escapado, CRLF/LF/CR.
 * `delimiter` es `,` o `;` (detectado en el encabezado). Devuelve filas de
 * celdas sin recortar; el recorte lo hace la validación.
 */
export function parseCsvText(text, delimiter = ",") {
  const sep = delimiter === ";" ? ";" : ",";
  const clean = String(text ?? "").replace(/^\uFEFF/, "");
  const rows = [];
  let row = [], field = "", quoted = false, i = 0;
  const pushField = () => { row.push(field); field = ""; };
  const pushRow = () => { pushField(); rows.push(row); row = []; };
  while (i < clean.length) {
    const ch = clean[i];
    if (quoted) {
      if (ch === '"') {
        if (clean[i + 1] === '"') { field += '"'; i += 2; continue; }
        quoted = false; i += 1; continue;
      }
      field += ch; i += 1; continue;
    }
    if (ch === '"') { quoted = true; i += 1; continue; }
    if (ch === sep) { pushField(); i += 1; continue; }
    if (ch === "\r" || ch === "\n") {
      if (ch === "\r" && clean[i + 1] === "\n") i += 1;
      pushRow(); i += 1; continue;
    }
    field += ch; i += 1;
  }
  if (quoted) throw new Error("CSV_INCOMPLETE_QUOTE");
  if (field !== "" || row.length > 0) pushRow();
  return rows;
}

function error(row, column, code, message) {
  return { row, column, code, message };
}

function checkLength(value, max, row, column, label) {
  return value.length > max
    ? error(row, column, "TOO_LONG", `${label} supera los ${max} caracteres.`)
    : null;
}

function validateProductsRow(values, rowNumber) {
  const errs = [];
  const [sku, name, category, barcode, unit, unitScaleRaw, tracksLotsRaw] = values;
  if (!sku) errs.push(error(rowNumber, "sku", "REQUIRED", "SKU requerido."));
  else { const e = checkLength(sku, 100, rowNumber, "sku", "El SKU"); if (e) errs.push(e); }
  if (!name) errs.push(error(rowNumber, "name", "REQUIRED", "Nombre requerido."));
  else { const e = checkLength(name, 160, rowNumber, "name", "El nombre"); if (e) errs.push(e); }
  if (!category) errs.push(error(rowNumber, "category", "REQUIRED", "Categoría requerida (nombre o identificador)."));
  else if (category.length > 120 && !UUID_RE.test(category)) {
    errs.push(error(rowNumber, "category", "TOO_LONG", "La categoría supera los 120 caracteres."));
  }
  if (barcode) { const e = checkLength(barcode, 100, rowNumber, "barcode", "El código de barras"); if (e) errs.push(e); }
  if (!unit) errs.push(error(rowNumber, "unit", "REQUIRED", "Unidad de medida requerida."));
  else { const e = checkLength(unit, 32, rowNumber, "unit", "La unidad"); if (e) errs.push(e); }
  let unitScale = null;
  if (!unitScaleRaw) errs.push(error(rowNumber, "unit_scale", "REQUIRED", "Decimales de unidad requeridos (0–6)."));
  else if (!/^\d+$/.test(unitScaleRaw) || Number(unitScaleRaw) > 6) {
    errs.push(error(rowNumber, "unit_scale", "INVALID_INTEGER", "Decimales de unidad inválidos: entero de 0 a 6."));
  } else unitScale = Number(unitScaleRaw);
  let tracksLots = null;
  if (!tracksLotsRaw) errs.push(error(rowNumber, "tracks_lots", "REQUIRED", "Control por lotes requerido (true o false)."));
  else if (!BOOLEAN_WORDS.has(tracksLotsRaw.toLowerCase())) {
    errs.push(error(rowNumber, "tracks_lots", "INVALID_BOOLEAN", "Control por lotes inválido: usa true o false."));
  } else tracksLots = BOOLEAN_WORDS.get(tracksLotsRaw.toLowerCase());
  if (errs.length) return { row: null, errors: errs };
  return {
    row: {
      row: rowNumber, sku, name, category,
      barcode: barcode || null, unit, unit_scale: unitScale, tracks_lots: tracksLots,
    },
    errors: [],
  };
}

function validateStockRow(values, rowNumber) {
  const errs = [];
  const [sku, locationCode, lotCode, kind, quantityRaw, reason, effectiveDate] = values;
  if (!sku) errs.push(error(rowNumber, "sku", "REQUIRED", "SKU requerido."));
  else { const e = checkLength(sku, 100, rowNumber, "sku", "El SKU"); if (e) errs.push(e); }
  if (!locationCode) errs.push(error(rowNumber, "location_code", "REQUIRED", "Código de ubicación requerido."));
  else { const e = checkLength(locationCode, 60, rowNumber, "location_code", "El código de ubicación"); if (e) errs.push(e); }
  if (lotCode) { const e = checkLength(lotCode, 100, rowNumber, "lot_code", "El código de lote"); if (e) errs.push(e); }
  if (!kind) errs.push(error(rowNumber, "kind", "REQUIRED", "Tipo de movimiento requerido."));
  else if (!STOCK_KINDS.includes(kind)) {
    errs.push(error(rowNumber, "kind", "INVALID_KIND", `Tipo de movimiento inválido: ${kind}.`));
  }
  let quantity = null;
  if (!quantityRaw) errs.push(error(rowNumber, "quantity", "REQUIRED", "Cantidad requerida."));
  else if (!DECIMAL_RE.test(quantityRaw) || Number(quantityRaw) <= 0) {
    errs.push(error(rowNumber, "quantity", "INVALID_DECIMAL", "Cantidad inválida: número positivo con hasta 6 decimales."));
  } else quantity = quantityRaw;
  if (!reason) errs.push(error(rowNumber, "reason", "REQUIRED", "Motivo requerido."));
  else { const e = checkLength(reason, 500, rowNumber, "reason", "El motivo"); if (e) errs.push(e); }
  if (effectiveDate && !isValidDate(effectiveDate)) {
    errs.push(error(rowNumber, "effective_date", "INVALID_DATE", "Fecha inválida: usa AAAA-MM-DD."));
  }
  if (errs.length) return { row: null, errors: errs };
  return {
    row: {
      row: rowNumber, sku, location_code: locationCode,
      lot_code: lotCode || null, kind, quantity, reason,
      effective_date: effectiveDate || null,
    },
    errors: [],
  };
}

/**
 * Simulación en cliente (dry-run sintáctico). No sustituye la simulación del
 * servidor, que valida contra el catálogo y las existencias reales.
 * Devuelve `{template, delimiter, totalRows, validRows, errors, canApply, summary}`.
 * `errors` se limita a los primeros 100; `errorCount` es el total real.
 */
export function simulateCsvImport(text, template) {
  if (!Object.prototype.hasOwnProperty.call(CSV_IMPORT_TEMPLATES, template)) {
    throw new Error("CSV_TEMPLATE_INVALID");
  }
  if (typeof text !== "string" || text.replace(/^\uFEFF/, "").trim() === "") {
    return {
      template, delimiter: ",", totalRows: 0, validRows: [],
      errors: [error(0, null, "EMPTY_FILE", "El archivo CSV está vacío.")],
      errorCount: 1, canApply: false,
    };
  }
  if (new TextEncoder().encode(text).length > MAX_CSV_IMPORT_BYTES) {
    return {
      template, delimiter: ",", totalRows: 0, validRows: [],
      errors: [error(0, null, "FILE_TOO_LARGE", "El archivo supera 1 MB.")],
      errorCount: 1, canApply: false,
    };
  }
  const firstLine = String(text ?? "").replace(/^\uFEFF/, "").split(/\r\n?|\n/)[0] ?? "";
  const delimiter = detectDelimiter(firstLine);
  const rawRows = parseCsvText(text, delimiter);
  const nonEmpty = rawRows.filter((r) => r.some((c) => c.trim() !== ""));
  if (nonEmpty.length === 0) {
    return {
      template, delimiter: ",", totalRows: 0, validRows: [],
      errors: [error(0, null, "EMPTY_FILE", "El archivo CSV está vacío.")],
      errorCount: 1, canApply: false,
    };
  }
  const spec = CSV_IMPORT_TEMPLATES[template];
  const header = nonEmpty[0].map((c) => c.trim().toLowerCase());
  const errors = [];
  const seen = new Set();
  for (const h of header) {
    if (!spec.columns.includes(h)) errors.push(error(1, h, "UNKNOWN_COLUMN", `Columna no reconocida: ${h}.`));
    if (seen.has(h)) errors.push(error(1, h, "DUPLICATE_COLUMN", `Columna repetida: ${h}.`));
    seen.add(h);
  }
  for (const required of spec.required) {
    if (!header.includes(required)) {
      errors.push(error(1, required, "MISSING_COLUMN", `Falta la columna requerida: ${required}.`));
    }
  }
  const dataRows = nonEmpty.slice(1);
  if (dataRows.length > MAX_CSV_IMPORT_ROWS) {
    errors.push(error(0, null, "TOO_MANY_ROWS", `El archivo tiene más de ${MAX_CSV_IMPORT_ROWS} filas.`));
  }
  const validRows = [];
  const validate = template === "products" ? validateProductsRow : validateStockRow;
  const limited = dataRows.slice(0, MAX_CSV_IMPORT_ROWS);
  limited.forEach((raw, idx) => {
    const rowNumber = idx + 2;
    // Reordena por nombre de columna: el CSV puede traerlas en otro orden.
    const byName = {};
    header.forEach((h, i) => { byName[h] = (raw[i] ?? "").trim(); });
    const values = spec.columns.map((c) => byName[c] ?? "");
    const { row, errors: rowErrors } = validate(values, rowNumber);
    if (rowErrors.length) errors.push(...rowErrors);
    else validRows.push(row);
  });
  const errorCount = errors.length;
  return {
    template,
    delimiter,
    totalRows: limited.length,
    validRows,
    errors: errors.slice(0, MAX_CSV_IMPORT_ERRORS),
    errorCount,
    canApply: errorCount === 0 && limited.length > 0,
    summary: {
      total: limited.length,
      valid: validRows.length,
      invalid: limited.length - validRows.length,
    },
  };
}

/** Plantilla descargable: encabezado + una fila de ejemplo. */
export function buildCsvTemplate(template) {
  if (!Object.prototype.hasOwnProperty.call(CSV_IMPORT_TEMPLATES, template)) {
    throw new Error("CSV_TEMPLATE_INVALID");
  }
  const spec = CSV_IMPORT_TEMPLATES[template];
  const header = spec.columns.join(",");
  const example = template === "products"
    ? "PAPEL-A4,Papel bond A4,Papelería,7501234567890,pieza,0,false"
    : "PAPEL-A4,ALM-CENTRO,,receive,100,Recepción de proveedor,2026-11-26";
  return "\uFEFF" + header + "\r\n" + example + "\r\n";
}

/**
 * Normalización para el hash de contenido: sin BOM, saltos LF, sin líneas
 * vacías al final. El cliente y el servidor deben hashear lo mismo.
 */
export function normalizeCsvForHash(text) {
  return String(text ?? "").replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n").replace(/\n+$/, "") + "\n";
}
