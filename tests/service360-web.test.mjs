import assert from "node:assert/strict";
import test from "node:test";
import { handleWebChannel } from "../lib/service360/web-channel.ts";

const channel = "32000000-0000-4000-8000-000000000001";
const otherChannel = "32000000-0000-4000-8000-000000000002";
const requestId = "32000000-0000-4000-8000-000000000003";
const token = "a".repeat(64);
const payload = { action: "send", requestId, subject: "Support", body: "  Hello  " };
function request(body, headers = {}) {
  return new Request("https://desk.example.test/api/service-360/web/" + channel, {
    method: "POST",
    headers: { Authorization: "Bearer " + token, "Content-Type": "application/json", ...headers },
    body: JSON.stringify(body),
  });
}

test("rejects foreign origins, invalid access, unsupported media and invalid text before persistence", async () => {
  for (const [req, expected] of [
    [request(payload, { origin: "https://other.example.test" }), 403],
    [request(payload, { origin: "https://sub.desk.example.test", "Sec-Fetch-Site": "same-site" }), 403],
    [request(payload, { "Sec-Fetch-Site": "cross-site" }), 403],
    [request(payload, { Authorization: "wrong" }), 401],
    [request(payload, { "Content-Type": "text/plain" }), 415],
    [request({ ...payload, body: "\u0000" }), 400],
    [request(payload, { "Content-Length": "65537" }), 413],
  ]) assert.equal((await handleWebChannel(req, channel, assert.fail)).status, expected);
});

test("scopes visitor access by channel and exposes only conversation messages", async () => {
  const calls = [];
  const exchange = async (params) => {
    calls.push(params);
    return params.p_action === "send" ? { status: "accepted", ticketId: requestId }
      : { status: "conversation", incoming: [], replies: [{ id: requestId, body: "Hello" }], internal: "secret" };
  };
  const sent = await handleWebChannel(request(payload, {
    origin: "https://external-proxy.example.test", "Sec-Fetch-Site": "same-origin",
  }), channel, exchange);
  assert.equal(sent.status, 201);
  assert.deepEqual(await sent.json(), { status: "accepted" });
  const read = await handleWebChannel(request({ action: "read" }), channel, exchange);
  assert.equal(read.headers.get("cache-control"), "no-store");
  assert.deepEqual(await read.json(), { status: "conversation", incoming: [], replies: [{ id: requestId, body: "Hello" }] });
  await handleWebChannel(request({ action: "read" }), otherChannel, exchange);
  assert.equal(calls[0].p_thread, calls[1].p_thread);
  assert.notEqual(calls[0].p_thread, calls[2].p_thread);
  assert.equal(calls[0].p_body, "Hello");
  assert.equal(JSON.stringify(calls).includes(token), false);
});
