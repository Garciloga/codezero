import test from "node:test";
import assert from "node:assert/strict";
import { MAX_PUNCH_BATCH, reconcilePunchQueue } from "../lib/time-tracking/web-punch-queue.ts";

const punch = clientPunchId => ({ clientPunchId });
test("removes acknowledged IDs only, retaining newly queued and unconfirmed punches", () => {
  const original = Array.from({ length: MAX_PUNCH_BATCH + 1 }, (_, i) => punch("p" + i));
  const batch = original.slice(0, MAX_PUNCH_BATCH);
  const current = [...original, punch("new")];
  const results = [
    { clientPunchId: "p0", status: "ACCEPTED", presence: "PROVISIONAL" },
    { clientPunchId: "p1", status: "DUPLICATE" },
    { clientPunchId: "p2", status: "REJECTED" },
    { clientPunchId: "p3", status: "unknown" },
    { clientPunchId: "p50", status: "ACCEPTED" },
    { clientPunchId: "new", status: "ACCEPTED" },
  ];
  assert.deepEqual(reconcilePunchQueue(current, batch, results), {
    remaining: current.slice(3), missing: 47, rejected: 1, provisional: 1,
  });
});

test("an incomplete acknowledgement never consumes the queue", () => {
  const pending = [punch("p0")];
  assert.deepEqual(reconcilePunchQueue(pending, pending, null), {
    remaining: pending, missing: 1, rejected: 0, provisional: 0,
  });
});
