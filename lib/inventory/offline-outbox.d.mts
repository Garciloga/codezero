export type InventoryDraftKind = "stock" | "count_submit" | "purchase_receive";
export type InventoryDraftStatus = "pending" | "syncing" | "synced" | "conflict" | "failed";
export interface BalanceSnapshotLine { productId: string; locationId: string; lotId: string | null; physical: number; available: number; }
export interface BalanceSnapshot { takenAt: string; balances: BalanceSnapshotLine[]; }
export interface ConflictDetail {
  productId: string | null; locationId: string; lotId: string | null;
  type: "insufficient" | "balance_changed" | "missing" | "server_rejected";
  required: number | null; available: number | null;
  snapshotPhysical?: number; serverPhysical?: number;
}
export interface DraftConflict { type: "insufficient" | "balance_changed"; details: ConflictDetail[]; }
export interface InventoryDraft {
  id: string; requestId: string; kind: InventoryDraftKind;
  organizationId: string; locationId: string;
  fields: Record<string, unknown>;
  snapshot: BalanceSnapshot | null;
  status: InventoryDraftStatus; attempts: number;
  lastError: string | null; conflict: DraftConflict | null;
  serverEventId: string | null; createdAt: string; updatedAt: string;
}
export interface OutboxStore {
  getAll(): Promise<InventoryDraft[]>;
  put(draft: InventoryDraft): Promise<void>;
  delete(id: string): Promise<void>;
  clear(): Promise<void>;
}
export interface OutboxSummary { total: number; pending: number; syncing: number; synced: number; conflict: number; failed: number; }
export type SyncResult =
  | { id: string; status: "synced"; eventId: string | null }
  | { id: string; status: "conflict"; conflict: DraftConflict }
  | { id: string; status: "failed"; message: string };
export type ConflictResolution = { id: string; status: "discarded" | "pending" };
export interface DraftInput {
  kind: InventoryDraftKind;
  organizationId: string;
  locationId: string;
  fields: Record<string, unknown>;
  snapshot?: { takenAt?: string; balances: Array<{ productId: string; locationId: string; lotId?: string | null; physical: number; available: number }> } | null;
}
export interface SyncDeps {
  submit: (kind: InventoryDraftKind, fields: Record<string, unknown>, requestId: string) => Promise<{ ok: true; eventId?: string | null } | { ok: false; code?: string; message?: string }>;
  readBalances: (draft: InventoryDraft) => Promise<BalanceSnapshotLine[]>;
  online?: boolean;
}
export interface Outbox {
  createDraft(input: DraftInput): Promise<InventoryDraft>;
  updateDraft(id: string, patch: { fields?: Record<string, unknown>; snapshot?: DraftInput["snapshot"] }): Promise<InventoryDraft>;
  deleteDraft(id: string): Promise<void>;
  listDrafts(status?: InventoryDraftStatus): Promise<InventoryDraft[]>;
  summarize(): Promise<OutboxSummary>;
  detectConflict(draft: InventoryDraft, serverBalances: BalanceSnapshotLine[]): DraftConflict | null;
  sync(deps: SyncDeps): Promise<SyncResult[]>;
  resolveConflict(id: string, choice: "discard" | "retry", freshSnapshot?: DraftInput["snapshot"]): Promise<ConflictResolution>;
}
export declare const DB_NAME: string;
export declare const STORE_NAME: string;
export declare const DRAFT_KINDS: ReadonlySet<InventoryDraftKind>;
export declare const DRAFT_STATUSES: ReadonlySet<InventoryDraftStatus>;
export declare const MAX_ATTEMPTS: number;
export declare function validateDraftInput(input: DraftInput): {
  kind: InventoryDraftKind; organizationId: string; locationId: string;
  fields: Record<string, unknown>; snapshot: BalanceSnapshot | null;
};
export declare function detectConflict(draft: InventoryDraft, serverBalances: BalanceSnapshotLine[]): DraftConflict | null;
export declare function summarizeOutbox(drafts: readonly InventoryDraft[]): OutboxSummary;
export declare function createMemoryOutboxStore(): OutboxStore;
export declare function createIndexedDbOutboxStore(dbName?: string): OutboxStore;
export declare function createOutbox(store: OutboxStore): Outbox;
