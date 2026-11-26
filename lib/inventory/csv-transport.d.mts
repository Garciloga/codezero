export type InventoryRpc = (
  name: string,
  args: Record<string, unknown>,
) => PromiseLike<{ data: unknown; error?: { code?: string } | null }>;
export type CsvImportTemplate = "products" | "stock";
export type CsvImportSimulationResult = {
  ok: boolean;
  message?: string;
  dryRun?: boolean;
  batchId?: string | null;
  template?: CsvImportTemplate;
  totalRows?: number;
  validRows?: readonly unknown[];
  errors?: readonly { row: number; column: string | null; code: string; message: string }[];
  errorCount?: number;
  canApply?: boolean;
};
export type CsvImportApplyResult = { ok: boolean; message?: string; appliedRows?: number; batchId?: string | null };
export type CsvExportRequestResult = {
  ok: boolean;
  message?: string;
  exportId?: string;
  csvText?: string;
  fileHash?: string;
  fileName?: string;
  rowCount?: number;
  includeCosts?: boolean;
  rows?: readonly Record<string, unknown>[];
  generatedAt?: string | null;
};
export type CsvExportAuditRow = {
  id: string;
  kind: string;
  actor_name: string;
  filters: Record<string, unknown>;
  row_count: number;
  file_hash: string;
  file_name: string;
  include_costs: boolean;
  created_at: string;
};
export function newRequestId(): string;
export function createCsvImportTransport(
  rpc: InventoryRpc,
  organizationId: string,
): {
  simulate(input: { template: CsvImportTemplate; csvText: string; requestId: string }): Promise<CsvImportSimulationResult>;
  apply(input: { requestId: string }): Promise<CsvImportApplyResult>;
};
export function createCsvExportTransport(
  rpc: InventoryRpc,
  organizationId: string,
): {
  requestExport(filters: unknown): Promise<CsvExportRequestResult>;
  readExportAudit(after?: string | null, limit?: number): Promise<{ items: CsvExportAuditRow[]; nextCursor: string | null }>;
};
