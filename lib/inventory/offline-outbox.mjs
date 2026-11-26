// Offline outbox for Inventory 360 drafts (Bloque 3, Frente 4).
// Pure queue logic over an injectable store interface; the real IndexedDB
// adapter is in this same file (createIndexedDbOutboxStore) and follows the
// pattern of lib/mobile-offline-store.ts, but on a SEPARATE database
// (garciloga-inventory-outbox-v1). Never reuse the private-notes store
// (garciloga-private-notes-v1): drafts are inventory data, not encrypted notes.
// Drafts are NOT counted until the server confirms them (design §22): this
// module never changes a balance; it only queues payloads and replays them
// through the idempotent server RPC with a stable request_id per draft.
// The server revalidates and authorizes everything.
const DB_NAME = "garciloga-inventory-outbox-v1";
const STORE_NAME = "drafts";
const DRAFT_KINDS = new Set(["stock", "count_submit", "purchase_receive"]);
const DRAFT_STATUSES = new Set(["pending", "syncing", "synced", "conflict", "failed"]);
const MAX_ATTEMPTS = 5;

function isUuid(v) {
  return typeof v === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
}
function newId() {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") return crypto.randomUUID();
  return "draft-" + Date.now().toString(36) + "-" + Math.floor(Math.random() * 0xffffffff).toString(36);
}
function isPlainObject(v) { return !!v && typeof v === "object" && !Array.isArray(v); }
function balanceKey(productId, locationId, lotId) {
  return JSON.stringify([productId, locationId, lotId ?? null]);
}

/** Validate a draft payload. Throws with a Spanish message on the first problem. */
function validateDraftInput(input) {
  if (!isPlainObject(input)) throw new Error("Borrador inválido.");
  if (!DRAFT_KINDS.has(input.kind)) throw new Error("Tipo de borrador no permitido.");
  if (!isUuid(input.organizationId)) throw new Error("Organización inválida.");
  if (!isUuid(input.locationId)) throw new Error("Ubicación inválida.");
  if (!isPlainObject(input.fields)) throw new Error("Datos del borrador inválidos.");
  if (typeof input.fields.reason !== "string" || !input.fields.reason.trim() || input.fields.reason.trim().length > 500)
    throw new Error("Motivo: requerido (máximo 500 caracteres).");
  if (input.kind === "stock") {
    if (!isUuid(input.fields.product_id)) throw new Error("Producto: identificador inválido.");
    if (!["receive", "sale", "consume", "waste", "customer_return", "supplier_return"].includes(input.fields.kind))
      throw new Error("Tipo de movimiento no permitido.");
    if (!Number.isSafeInteger(input.fields.quantity) || input.fields.quantity < 1)
      throw new Error("Cantidad: entero mayor que cero.");
    if (input.fields.lot_id !== undefined && input.fields.lot_id !== null && !isUuid(input.fields.lot_id))
      throw new Error("Lote: identificador inválido.");
  }
  if (input.kind === "count_submit") {
    if (!Number.isSafeInteger(input.fields.quantity) || input.fields.quantity < 0)
      throw new Error("Cantidad contada: entero mayor o igual que cero.");
    if (!isUuid(input.fields.product_id)) throw new Error("Producto: identificador inválido.");
  }
  if (input.kind === "purchase_receive") {
    if (!isUuid(input.fields.order_id)) throw new Error("Orden: identificador inválido.");
    if (!isUuid(input.fields.product_id)) throw new Error("Producto: identificador inválido.");
    if (!Number.isSafeInteger(input.fields.quantity) || input.fields.quantity < 1)
      throw new Error("Cantidad: entero mayor que cero.");
  }
  if (input.snapshot !== undefined && input.snapshot !== null) validateSnapshot(input.snapshot);
  return {
    kind: input.kind,
    organizationId: input.organizationId,
    locationId: input.locationId,
    fields: { ...input.fields, reason: input.fields.reason.trim() },
    snapshot: input.snapshot ? normalizeSnapshot(input.snapshot) : null,
  };
}
function validateSnapshot(snapshot) {
  if (!isPlainObject(snapshot) || !Array.isArray(snapshot.balances))
    throw new Error("Foto de existencias inválida.");
  for (const b of snapshot.balances) {
    if (!b || !isUuid(b.productId) || !isUuid(b.locationId) ||
      (b.lotId !== null && b.lotId !== undefined && !isUuid(b.lotId)) ||
      !Number.isSafeInteger(b.physical) || b.physical < 0 ||
      !Number.isSafeInteger(b.available) || b.available < 0 || b.available > b.physical)
      throw new Error("Foto de existencias inválida.");
  }
}
function normalizeSnapshot(snapshot) {
  return {
    takenAt: typeof snapshot.takenAt === "string" ? snapshot.takenAt : new Date().toISOString(),
    balances: snapshot.balances.map((b) => ({
      productId: b.productId, locationId: b.locationId, lotId: b.lotId ?? null,
      physical: b.physical, available: b.available,
    })),
  };
}
function draftLines(draft) {
  // One balance line per draft: drafts carry a single product/quantity.
  if (draft.kind === "stock" || draft.kind === "count_submit" || draft.kind === "purchase_receive") {
    return [{
      productId: draft.fields.product_id,
      locationId: draft.locationId,
      lotId: draft.fields.lot_id ?? null,
      quantity: draft.fields.quantity,
    }];
  }
  return [];
}

/**
 * Detect an explicit conflict between a draft and the server balances.
 * Returns null when there is no conflict, otherwise
 * {type:"insufficient"|"balance_changed", details:[...]}.
 * A balance that changed on the server since the snapshot was taken is a
 * conflict even when the quantity would still fit: the user must choose
 * explicitly (design §22), the outbox never silently overwrites.
 */
function detectConflict(draft, serverBalances) {
  if (!Array.isArray(serverBalances)) throw new Error("Existencias del servidor inválidas.");
  const server = new Map(serverBalances.map((b) => [balanceKey(b.productId, b.locationId, b.lotId ?? null), b]));
  const details = [];
  for (const line of draftLines(draft)) {
    const key = balanceKey(line.productId, line.locationId, line.lotId);
    const current = server.get(key);
    if (!current) {
      details.push({ productId: line.productId, locationId: line.locationId, lotId: line.lotId, type: "missing", required: line.quantity, available: 0 });
      continue;
    }
    const snap = draft.snapshot?.balances.find((b) => balanceKey(b.productId, b.locationId, b.lotId) === key);
    if (snap && snap.physical !== current.physical)
      details.push({ productId: line.productId, locationId: line.locationId, lotId: line.lotId, type: "balance_changed", snapshotPhysical: snap.physical, serverPhysical: current.physical, required: line.quantity, available: current.available });
    if (draft.kind !== "count_submit" && line.quantity > current.available)
      details.push({ productId: line.productId, locationId: line.locationId, lotId: line.lotId, type: "insufficient", required: line.quantity, available: current.available });
  }
  if (!details.length) return null;
  return { type: details.some((d) => d.type === "insufficient" || d.type === "missing") ? "insufficient" : "balance_changed", details };
}

function createMemoryOutboxStore() {
  const rows = new Map();
  return {
    async getAll() { return Array.from(rows.values()).map((d) => JSON.parse(JSON.stringify(d))); },
    async put(draft) { rows.set(draft.id, JSON.parse(JSON.stringify(draft))); },
    async delete(id) { rows.delete(id); },
    async clear() { rows.clear(); },
  };
}

/** IndexedDB adapter (browser only). Same open/transaction pattern as lib/mobile-offline-store.ts. */
function createIndexedDbOutboxStore(dbName = DB_NAME) {
  function database() {
    return new Promise((resolve, reject) => {
      if (typeof indexedDB === "undefined") { reject(new Error("OFFLINE_STORAGE_UNAVAILABLE")); return; }
      const request = indexedDB.open(dbName, 1);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          const store = db.createObjectStore(STORE_NAME, { keyPath: "id" });
          store.createIndex("status", "status", { unique: false });
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(new Error("OFFLINE_STORAGE_UNAVAILABLE"));
      request.onblocked = () => reject(new Error("OFFLINE_STORAGE_BUSY"));
    });
  }
  async function transact(mode, handler) {
    const db = await database();
    try {
      return await new Promise((resolve, reject) => {
        let settled = false, output;
        const tx = db.transaction(STORE_NAME, mode);
        tx.onerror = () => { if (!settled) { settled = true; reject(new Error("OFFLINE_STORAGE_UNAVAILABLE")); } };
        tx.onabort = () => { if (!settled) { settled = true; reject(new Error("OFFLINE_STORAGE_UNAVAILABLE")); } };
        tx.oncomplete = () => { if (!settled) { settled = true; resolve(output); } };
        try {
          const request = handler(tx.objectStore(STORE_NAME));
          request.onsuccess = () => { output = request.result; };
          request.onerror = () => { tx.abort(); };
        } catch (e) { tx.abort(); if (!settled) { settled = true; reject(e); } }
      });
    } finally { db.close(); }
  }
  return {
    async getAll() { return transact("readonly", (store) => store.getAll()); },
    async put(draft) { await transact("readwrite", (store) => store.put(draft)); },
    async delete(id) { await transact("readwrite", (store) => store.delete(id)); },
    async clear() { await transact("readwrite", (store) => store.clear()); },
  };
}

function summarizeOutbox(drafts) {
  const out = { total: drafts.length, pending: 0, syncing: 0, synced: 0, conflict: 0, failed: 0 };
  for (const d of drafts) if (DRAFT_STATUSES.has(d.status)) out[d.status] += 1;
  return out;
}

function createOutbox(store) {
  if (!store || typeof store.getAll !== "function" || typeof store.put !== "function" || typeof store.delete !== "function")
    throw new Error("Configuración inválida.");
  async function get(id) {
    const all = await store.getAll();
    return all.find((d) => d.id === id) ?? null;
  }
  return {
    async createDraft(input) {
      const clean = validateDraftInput(input);
      const now = new Date().toISOString();
      const draft = {
        id: newId(), requestId: newId(), ...clean,
        status: "pending", attempts: 0, lastError: null, conflict: null,
        serverEventId: null, createdAt: now, updatedAt: now,
      };
      await store.put(draft);
      return draft;
    },
    /** Edit a draft that has not synced yet. A changed payload gets a NEW request_id: the server rejects a reused request_id with a different payload. */
    async updateDraft(id, patch) {
      const draft = await get(id);
      if (!draft) throw new Error("Borrador no encontrado.");
      if (draft.status === "synced" || draft.status === "syncing") throw new Error("Este borrador ya no se puede editar.");
      const merged = validateDraftInput({
        kind: draft.kind, organizationId: draft.organizationId, locationId: draft.locationId,
        fields: { ...draft.fields, ...(patch.fields ?? {}) },
        snapshot: patch.snapshot !== undefined ? patch.snapshot : draft.snapshot,
      });
      const now = new Date().toISOString();
      const next = { ...draft, ...merged, requestId: newId(), status: "pending", attempts: 0, lastError: null, conflict: null, updatedAt: now };
      await store.put(next);
      return next;
    },
    async deleteDraft(id) { await store.delete(id); },
    async listDrafts(status) {
      const all = await store.getAll();
      const rows = status ? all.filter((d) => d.status === status) : all;
      return rows.sort((a, b) => (a.createdAt < b.createdAt ? -1 : 1));
    },
    async summarize() { return summarizeOutbox(await store.getAll()); },
    detectConflict,
    /**
     * Sync pending/failed drafts in creation order.
     * submit(kind, fields, requestId) is the injected transport (e.g. inventory_submit
     * via createInventoryTransport): it must return {ok:true, eventId?} or
     * {ok:false, code?, message?}. readBalances() returns the server balances
     * for the draft's location. A network throw keeps the draft pending/failed
     * for the next retry; the same request_id is reused, so a retry that
     * arrives twice is idempotent on the server.
     */
    async sync({ submit, readBalances, online = true } = {}) {
      if (typeof submit !== "function" || typeof readBalances !== "function") throw new Error("Configuración inválida.");
      const results = [];
      if (!online) return results;
      for (const draft of await this.listDrafts()) {
        if (draft.status !== "pending" && draft.status !== "failed") continue;
        if (draft.attempts >= MAX_ATTEMPTS) continue;
        const syncing = { ...draft, status: "syncing", updatedAt: new Date().toISOString() };
        await store.put(syncing);
        try {
          const balances = await readBalances(draft);
          const conflict = detectConflict(draft, balances);
          if (conflict) {
            const next = { ...syncing, status: "conflict", conflict, updatedAt: new Date().toISOString() };
            await store.put(next);
            results.push({ id: draft.id, status: "conflict", conflict });
            continue;
          }
          const r = await submit(draft.kind, draft.fields, draft.requestId);
          if (r && r.ok === true) {
            const next = { ...syncing, status: "synced", serverEventId: r.eventId ?? null, lastError: null, updatedAt: new Date().toISOString() };
            await store.put(next);
            results.push({ id: draft.id, status: "synced", eventId: r.eventId ?? null });
          } else if (r && (r.code === "23514" || r.code === "22023")) {
            const conflict = { type: "insufficient", details: [{ productId: draft.fields.product_id ?? null, locationId: draft.locationId, lotId: draft.fields.lot_id ?? null, type: "server_rejected", required: draft.fields.quantity ?? null, available: null }] };
            const next = { ...syncing, status: "conflict", conflict, lastError: r.message ?? null, updatedAt: new Date().toISOString() };
            await store.put(next);
            results.push({ id: draft.id, status: "conflict", conflict });
          } else {
            const next = { ...syncing, status: "failed", attempts: syncing.attempts + 1, lastError: (r && r.message) || "No se pudo confirmar el borrador.", updatedAt: new Date().toISOString() };
            await store.put(next);
            results.push({ id: draft.id, status: "failed", message: next.lastError });
          }
        } catch (e) {
          const next = { ...syncing, status: "failed", attempts: syncing.attempts + 1, lastError: e instanceof Error ? e.message : "Sin conexión.", updatedAt: new Date().toISOString() };
          await store.put(next);
          results.push({ id: draft.id, status: "failed", message: next.lastError });
        }
      }
      return results;
    },
    /**
     * Explicit conflict resolution, chosen by the user in the UI.
     * "discard": delete the draft (nothing was ever counted).
     * "retry": re-queue with a fresh server snapshot; the user accepts the
     * current server balance as the new base. Same request_id: the server
     * never recorded it (the conflict was detected before submit, or the
     * server rejected it before writing a receipt).
     */
    async resolveConflict(id, choice, freshSnapshot) {
      const draft = await get(id);
      if (!draft) throw new Error("Borrador no encontrado.");
      if (draft.status !== "conflict") throw new Error("Este borrador no tiene un conflicto pendiente.");
      if (choice === "discard") { await store.delete(id); return { id, status: "discarded" }; }
      if (choice === "retry") {
        if (freshSnapshot === undefined || freshSnapshot === null) throw new Error("Falta la foto actual de existencias.");
        validateSnapshot(freshSnapshot);
        const next = { ...draft, snapshot: normalizeSnapshot(freshSnapshot), status: "pending", conflict: null, lastError: null, attempts: 0, updatedAt: new Date().toISOString() };
        await store.put(next);
        return { id, status: "pending" };
      }
      throw new Error("Resolución de conflicto no permitida.");
    },
  };
}

export { DB_NAME, STORE_NAME, DRAFT_KINDS, DRAFT_STATUSES, MAX_ATTEMPTS, validateDraftInput, detectConflict, summarizeOutbox, createMemoryOutboxStore, createIndexedDbOutboxStore, createOutbox };
