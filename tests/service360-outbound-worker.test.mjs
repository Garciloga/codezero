import test from "node:test";
import assert from "node:assert/strict";
import { drainOutbound, outboundSenders } from "../lib/service360/outbound-worker.ts";

const seq = (provider, outcomes) => ({ provider, next: async () => outcomes.shift() ?? "empty" });

test("drains each channel until empty and counts outcomes", async () => {
  const s = await drainOutbound([seq("telegram", ["sent", "sent", "failed"]), seq("resend", ["sent"])], Date.now() + 1000);
  assert.deepEqual(s.telegram, { sent: 2, retry: 0, failed: 1, unavailable: 0 });
  assert.equal(s.resend.sent, 1);
});

test("stops a channel on retry, unavailable or thrown error", async () => {
  const calls = { a: 0 };
  const s = await drainOutbound([
    seq("telegram", ["retry", "sent"]),
    seq("whatsapp", ["unavailable", "sent"]),
    { provider: "resend", next: async () => { calls.a += 1; throw new Error("x"); } },
  ], Date.now() + 1000);
  assert.deepEqual(s.telegram, { sent: 0, retry: 1, failed: 0, unavailable: 0 });
  assert.equal(s.whatsapp.unavailable, 1);
  assert.equal(calls.a, 1);
});

test("respects the per-channel cap and the deadline", async () => {
  const many = () => seq("telegram", Array(50).fill("sent"));
  assert.equal((await drainOutbound([many()], Date.now() + 1000, 3)).telegram.sent, 3);
  assert.equal((await drainOutbound([many()], Date.now() - 1)).telegram.sent, 0);
});

test("builds no senders without configuration", () => {
  assert.equal(outboundSenders({}, async () => null).length, 0);
});
