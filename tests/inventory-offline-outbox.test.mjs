import test from "node:test";
import { createMemoryOutboxStore, createOutbox, detectConflict, summarizeOutbox, validateDraftInput } from "../lib/inventory/offline-outbox.mjs";

const ORG = "11111111-1111-4111-8111-111111111111";
const LOC = "22222222-2222-4222-8222-222222222222";
const PROD = "33333333-3333-4333-8333-333333333333";
const LOT = "44444444-4444-4444-8444-444444444444";

function stockDraft(over = {}) {
  return {
    kind: "stock", organizationId: ORG, locationId: LOC,
    fields: { product_id: PROD, location_id: LOC, lot_id: null, kind: "sale", quantity: 5, reason: "venta mostrador" },
    snapshot: { takenAt: "2026-11-25T12:00:00Z", balances: [{ productId: PROD, locationId: LOC, lotId: null, physical: 100, available: 90 }] },
    ...over,
  };
}
function serverBalances(physical = 100, available = 90) {
  return [{ productId: PROD, locationId: LOC, lotId: null, physical, available }];
}
function eq(a, b) { if (a !== b) throw new Error("expected " + b + " got " + a); }
function throws(fn, msg) { try { fn(); } catch (e) { if (String(e.message).includes(msg)) return; throw e; } throw new Error("expected error: " + msg); }
async function rejects(p, msg) { try { await p; } catch (e) { if (String(e.message).includes(msg)) return; throw e; } throw new Error("expected rejection: " + msg); }

test("draft creation assigns stable ids and pending status", async () => {
  const box = createOutbox(createMemoryOutboxStore());
  const d = await box.createDraft(stockDraft());
  eq(d.status, "pending"); eq(d.attempts, 0); eq(d.conflict, null);
  if (!d.id || !d.requestId || d.id === d.requestId) throw new Error("ids missing or equal");
});
test("draft validation rejects bad kind, quantity and missing reason", () => {
  throws(() => validateDraftInput(stockDraft({ kind: "teleport" })), "no permitido");
  throws(() => validateDraftInput(stockDraft({ fields: { product_id: PROD, location_id: LOC, kind: "sale", quantity: 0, reason: "x" } })), "mayor que cero");
  throws(() => validateDraftInput(stockDraft({ fields: { product_id: PROD, location_id: LOC, kind: "sale", quantity: 5, reason: "  " } })), "Motivo");
});
test("drafts are never counted: create only queues, no balance math", async () => {
  const box = createOutbox(createMemoryOutboxStore());
  await box.createDraft(stockDraft());
  eq((await box.summarize()).pending, 1);
  eq((await box.listDrafts()).length, 1);
});
test("update changes payload and rotates request_id; delete removes", async () => {
  const box = createOutbox(createMemoryOutboxStore());
  const d = await box.createDraft(stockDraft());
  const u = await box.updateDraft(d.id, { fields: { quantity: 7 } });
  eq(u.fields.quantity, 7);
  if (u.requestId === d.requestId) throw new Error("request_id must rotate on edit");
  eq(u.status, "pending");
  await box.deleteDraft(d.id);
  eq((await box.listDrafts()).length, 0);
});
test("synced drafts cannot be edited", async () => {
  const box = createOutbox(createMemoryOutboxStore());
  const d = await box.createDraft(stockDraft());
  const submit = async () => ({ ok: true, eventId: "evt-1" });
  const readBalances = async () => serverBalances();
  await box.sync({ submit, readBalances });
  await rejects(box.updateDraft(d.id, { fields: { quantity: 9 } }), "ya no se puede editar");
});
test("no conflict when server balance is unchanged and stock suffices", () => {
  const d = { ...stockDraft(), snapshot: { takenAt: "2026-11-25T12:00:00Z", balances: serverBalances() } };
  eq(detectConflict(d, serverBalances()), null);
});
test("balance changed on server is an explicit conflict even when stock suffices", () => {
  const d = stockDraft();
  const c = detectConflict(d, serverBalances(95, 85));
  if (!c || c.type !== "balance_changed") throw new Error("expected balance_changed conflict");
  eq(c.details[0].snapshotPhysical, 100); eq(c.details[0].serverPhysical, 95);
});
test("insufficient stock is a conflict", () => {
  const d = stockDraft();
  const c = detectConflict(d, serverBalances(100, 3));
  if (!c || c.type !== "insufficient") throw new Error("expected insufficient conflict");
});
test("sync reuses request_id and marks synced with server event", async () => {
  const box = createOutbox(createMemoryOutboxStore());
  const d = await box.createDraft(stockDraft());
  const seen = [];
  const submit = async (kind, fields, requestId) => { seen.push(requestId); return { ok: true, eventId: "evt-9" }; };
  const results = await box.sync({ submit, readBalances: async () => serverBalances() });
  eq(results[0].status, "synced"); eq(seen[0], d.requestId);
  eq((await box.listDrafts("synced"))[0].serverEventId, "evt-9");
});
test("sync retry after network failure reuses the same request_id (idempotent)", async () => {
  const box = createOutbox(createMemoryOutboxStore());
  const d = await box.createDraft(stockDraft());
  const seen = [];
  let calls = 0;
  const submit = async (kind, fields, requestId) => { calls++; seen.push(requestId); if (calls === 1) throw new Error("network down"); return { ok: true, eventId: "evt-2" }; };
  const first = await box.sync({ submit, readBalances: async () => serverBalances() });
  eq(first[0].status, "failed");
  const second = await box.sync({ submit, readBalances: async () => serverBalances() });
  eq(second[0].status, "synced");
  if (seen[0] !== seen[1] || seen[1] !== d.requestId) throw new Error("request_id must be reused across retries");
});
test("server 23514 rejection becomes an explicit conflict, not a silent drop", async () => {
  const box = createOutbox(createMemoryOutboxStore());
  await box.createDraft(stockDraft());
  const submit = async () => ({ ok: false, code: "23514", message: "insufficient available stock" });
  const results = await box.sync({ submit, readBalances: async () => serverBalances() });
  eq(results[0].status, "conflict");
  eq((await box.listDrafts("conflict")).length, 1);
});
test("offline sync does nothing when offline", async () => {
  const box = createOutbox(createMemoryOutboxStore());
  await box.createDraft(stockDraft());
  let called = false;
  const results = await box.sync({ submit: async () => { called = true; return { ok: true }; }, readBalances: async () => serverBalances(), online: false });
  eq(results.length, 0); eq(called, false);
  eq((await box.summarize()).pending, 1);
});
test("conflict resolution: discard deletes, retry re-queues with fresh snapshot", async () => {
  const box = createOutbox(createMemoryOutboxStore());
  const d1 = await box.createDraft(stockDraft());
  const submit = async () => ({ ok: false, code: "23514", message: "no" });
  await box.sync({ submit, readBalances: async () => serverBalances(100, 1) });
  const gone = await box.resolveConflict(d1.id, "discard");
  eq(gone.status, "discarded");
  eq((await box.listDrafts()).length, 0);
  const d2 = await box.createDraft(stockDraft());
  await box.sync({ submit, readBalances: async () => serverBalances(100, 1) });
  const back = await box.resolveConflict(d2.id, "retry", { takenAt: "2026-11-25T13:00:00Z", balances: serverBalances(100, 90) });
  eq(back.status, "pending");
  eq((await box.listDrafts("pending"))[0].snapshot.balances[0].available, 90);
});
test("count drafts never conflict on quantity, only on changed balance", () => {
  const d = stockDraft({ kind: "count_submit", fields: { product_id: PROD, location_id: LOC, quantity: 200, reason: "conteo ciego" } });
  eq(detectConflict(d, serverBalances(100, 0)), null);
});
test("summarize counts by status", async () => {
  const box = createOutbox(createMemoryOutboxStore());
  await box.createDraft(stockDraft());
  await box.createDraft(stockDraft({ kind: "count_submit", fields: { product_id: PROD, location_id: LOC, quantity: 3, reason: "conteo" } }));
  const s = summarizeOutbox(await box.listDrafts());
  eq(s.total, 2); eq(s.pending, 2); eq(s.synced, 0);
});
