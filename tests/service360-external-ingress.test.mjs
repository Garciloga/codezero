import { createHash } from "node:crypto";
import assert from "node:assert/strict";
import test from "node:test";
import { handleExternalIngress } from "../lib/service360/external-ingress.ts";

const channel = "31000000-0000-4000-8000-000000000001";
const ticketId = "41000000-0000-4000-8000-000000000001";
const token = "s360_" + "c".repeat(64);
const event = { eventId: "evt-1", threadId: "ticket:42", subject: "  Request  ", body: " Message " };

function request(value = event, headers = {}) {
  return new Request("https://example.test/events", {
    method: "POST",
    body: JSON.stringify(value),
    headers: { "content-type": "application/json", authorization: `Bearer ${token}`, ...headers },
  });
}

test("accepts and normalizes the external API envelope without forwarding plaintext credentials", async () => {
  const response = await handleExternalIngress(request(), channel, async (delivery) => {
    assert.deepEqual(delivery, {
      ...event, subject: "Request", body: "Message", channelId: channel,
      digest: createHash("sha256").update(token).digest("hex"),
    });
    return { status: "accepted", ticketId, internalData: "not exposed" };
  });
  assert.equal(response.status, 201);
  assert.equal(response.headers.get("cache-control"), "no-store");
  assert.deepEqual(await response.json(), { status: "accepted", ticketId });
});

test("rejects missing credentials, unsupported media, invalid fields and streamed oversized bodies before persistence", async () => {
  const invalid = [
    [request(event, { authorization: "Bearer invalid" }), 401],
    [request(event, { "content-type": "text/plain" }), 415],
    [request({ ...event, organizationId: channel }), 400],
    [request({ ...event, subject: "  " }), 400],
    [request({ ...event, body: "escape\0sequence" }), 400],
    [request({ ...event, body: "a".repeat(70_000) }), 413],
  ];
  let writes = 0;
  for (const [input, expected] of invalid) {
    const response = await handleExternalIngress(input, channel, async () => { writes += 1; });
    assert.equal(response.status, expected);
  }
  assert.equal(writes, 0);
});

test("maps domain outcomes to retryable and terminal HTTP responses", async () => {
  for (const [status, code] of [["duplicate", 200], ["unauthorized", 401], ["conflict", 409], ["rate_limited", 429]]) {
    const response = await handleExternalIngress(request(), channel, async () => ({ status, ticketId }));
    assert.equal(response.status, code);
    assert.deepEqual(await response.json(), status === "duplicate" ? { status, ticketId } : { status });
    if (code === 429) assert.equal(response.headers.get("retry-after"), "60");
  }
  const unavailable = await handleExternalIngress(request(), channel, async () => {
    throw new Error("private database error");
  });
  assert.equal(unavailable.status, 503);
  assert.deepEqual(await unavailable.json(), { status: "temporarily_unavailable" });
});

test("provider delivery commands validate leases and expose only the delivery contract", async () => {
  const { handleExternalDelivery } = await import("../lib/service360/external-delivery.ts");
  const claim = request({ action: "claim" });
  const leaseToken = "51000000-0000-4000-8000-000000000001";
  const delivery = { status: "leased", deliveryId: ticketId, leaseToken, leaseUntil: "2026-12-03T01:00:00Z", threadId: "thread:1", body: "Reply", attempt: 1 };
  const leased = await handleExternalDelivery(claim, channel, async (channelId, digest, command) => {
    assert.equal(channelId, channel);
    assert.match(digest, /^[0-9a-f]{64}$/);
    assert.deepEqual(command, { action: "claim" });
    return { ...delivery, organizationId: "private" };
  });
  assert.deepEqual(await leased.json(), delivery);
  const empty = await handleExternalDelivery(request({ action: "claim" }), channel, async () => ({ status: "empty" }));
  assert.equal(empty.status, 204);
  assert.equal(await empty.text(), "");
  const invalid = await handleExternalDelivery(
    request({ action: "ack", deliveryId: ticketId, leaseToken: "wrong", outcome: "sent" }), channel,
    async () => { assert.fail("Invalid ack reached persistence"); },
  );
  assert.equal(invalid.status, 400);
});
