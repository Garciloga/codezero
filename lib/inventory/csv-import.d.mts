export type CsvImportTemplate = "products" | "stock";
export type CsvImportDelimiter = "," | ";";
export type CsvImportErrorCode =
  | "EMPTY_FILE" | "FILE_TOO_LARGE" | "TOO_MANY_ROWS" | "UNKNOWN_COLUMN"
  | "MISSING_COLUMN" | "DUPLICATE_COLUMN" | "REQUIRED" | "TOO_LONG"
  | "INVALID_INTEGER" | "INVALID_DECIMAL" | "INVALID_BOOLEAN"
  | "INVALID_KIND" | "INVALID_DATE";
export type CsvImportError = { row: number; column: string | null; code: CsvImportErrorCode; message: string };
export type CsvProductRow = {
  row: number; sku: string; name: string; category: string; barcode: string | null;
  unit: string; unit_scale: number; tracks_lots: boolean;
};
export type CsvStockRow = {
  row: number; sku: string; location_code: string; lot_code: string | null;
  kind: "receive" | "sale" | "consume" | "waste" | "customer_return" | "supplier_return";
  quantity: string; reason: string; effective_date: string | null;
};
export type CsvImportSimulation = {
  template: CsvImportTemplate;
  delimiter: CsvImportDelimiter;
  totalRows: number;
  validRows: readonly (CsvProductRow | CsvStockRow)[];
  errors: readonly CsvImportError[];
  errorCount: number;
  canApply: boolean;
  summary: { total: number; valid: number; invalid: number };
};
export const MAX_CSV_IMPORT_BYTES: number;
export const MAX_CSV_IMPORT_ROWS: number;
export const MAX_CSV_IMPORT_ERRORS: number;
export const CSV_IMPORT_TEMPLATES: Readonly<Record<CsvImportTemplate, {
  label: string; columns: readonly string[]; required: readonly string[];
}>>;
export const STOCK_KINDS: readonly string[];
export function detectDelimiter(headerLine: string): CsvImportDelimiter;
export function parseCsvText(text: string, delimiter?: CsvImportDelimiter): string[][];
export function simulateCsvImport(text: string, template: CsvImportTemplate): CsvImportSimulation;
export function buildCsvTemplate(template: CsvImportTemplate): string;
export function normalizeCsvForHash(text: string): string;
