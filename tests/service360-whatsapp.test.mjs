import { createHmac } from "node:crypto";
import assert from "node:assert/strict";
import test from "node:test";
import { decryptWhatsAppRecipient, handleWhatsAppWebhook, parseWhatsAppConfig, verifyWhatsAppWebhook } from "../lib/service360/whatsapp.ts";
import { sendNextWhatsAppReply } from "../lib/service360/whatsapp-send.ts";

const env = {
  sandbox: {
    appSecret: "meta-app-secret-for-test-only",
    verifyToken: "meta-verify-token-for-test-only",
    routingKey: "f".repeat(64),
    accounts: [
      { wabaId: "1081", phoneNumberId: "2031", channelId: "32000000-0000-4000-8000-000000000001", channelToken: "s360_" + "e".repeat(64) },
      { wabaId: "1082", phoneNumberId: "2032", channelId: "32000000-0000-4000-8000-000000000002", channelToken: "s360_" + "a".repeat(64) },
    ],
  },
};
const app = parseWhatsAppConfig(JSON.stringify(env)).get("sandbox");
const phone = "15550000001";
const inboxURL = "https://service360.example.test/api/service-360/whatsapp/sandbox";
const payload = (entry) => ({ object: "whatsapp_business_account", entry });
function entry(waba = "1081", number = "2031", content = {}) {
  return { id: waba, changes: [{ field: "messages", value: { messaging_product: "whatsapp", metadata: { phone_number_id: number }, ...content } }] };
}
function message(id = "wamid.IncomingFirst=") {
  return { id, from: phone, timestamp: "1796259600", type: "text", text: { body: " Hola 👋 " } };
}
function signed(value, tamper) {
  const body = typeof value === "string" ? value : JSON.stringify(value);
  const signature = createHmac("sha256", app.appSecret).update(body).digest("hex");
  return new Request(inboxURL, { method: "POST", headers: { "content-type": "application/json", "x-hub-signature-256": "sha256=" + signature }, body: body + (tamper ?? "") });
}

test("Meta verification returns only the challenge after checking the app token", async () => {
  const correct = new URL(inboxURL);
  correct.search = new URLSearchParams({ "hub.mode": "subscribe", "hub.challenge": "90210", "hub.verify_token": app.verifyToken });
  assert.equal(await verifyWhatsAppWebhook(new Request(correct), app).text(), "90210");
  correct.searchParams.set("hub.verify_token", "wrong");
  assert.equal(verifyWhatsAppWebhook(new Request(correct), app).status, 403);
});

test("rejects modified bytes and routes signed batches by WABA and phone number", async () => {
  const incoming = payload([
    entry("1081", "2031", { messages: [message()] }),
    entry("1081", "2032", { messages: [message()] }),
    entry("1082", "2032", { statuses: [{ id: "wamid.Outbound=", status: "delivered", timestamp: "1796259600" }] }),
  ]);
  const captured = [];
  const processor = async (account, event) => { captured.push({ account, event }); return "accepted"; };
  assert.equal((await handleWhatsAppWebhook(signed(incoming, " "), app, processor)).status, 403);
  assert.equal(captured.length, 0);
  assert.equal((await handleWhatsAppWebhook(signed(incoming), app, processor)).status, 200);
  assert.deepEqual(captured.map((item) => [item.account.phoneNumberId, item.event.kind]), [["2031", "message"], ["2032", "receipt"]]);
  const { account, event } = captured[0];
  assert.equal(event.body, "Hola 👋");
  assert.match(event.eventId, /^wa:[a-f0-9]{64}$/);
  assert.equal(JSON.stringify(event).includes(phone), false);
  assert.equal(decryptWhatsAppRecipient(event.encryptedRecipient, app.routingKey, account.channelId, event.threadId), phone);
  assert.throws(() => decryptWhatsAppRecipient(event.encryptedRecipient, app.routingKey, captured[1].account.channelId, event.threadId));
  await handleWhatsAppWebhook(signed(payload([entry("1081", "2031", { messages: [message()] })])), app, processor);
  assert.equal(captured[2].event.eventId, event.eventId);
  assert.equal(captured[2].event.threadId, event.threadId);
});

test("returns a retry response for partial database failure after processing other entries", async () => {
  let processed = 0;
  const response = await handleWhatsAppWebhook(signed(payload([entry("1081", "2031", { messages: [message(), message("wamid.Another=")] })])),
    app, async () => ++processed === 1 ? "rate_limited" : "accepted");
  assert.equal(response.status, 503);
  assert.equal(processed, 2);
});

test("worker sends a reserved reply and never sends an uncertain or already accepted attempt again", async () => {
  const account = app.accounts[0];
  let event;
  await handleWhatsAppWebhook(signed(payload([entry("1081", "2031", { messages: [message()] })])),
    app, async (_account, item) => { event = item; return "accepted"; });
  const graph = { version: "v27.0", accessToken: "test-only" };
  const calls = [];
  let sent = 0;
  let preparation = { status: "reserved", encryptedRecipient: event.encryptedRecipient, threadId: event.threadId,
    sendBefore: new Date(Date.now() + 60_000).toISOString(), body: "Reply" };
  const rpc = async (name, params) => {
    calls.push([name, params]);
    if (params.p_action === "claim") return { status: "leased", deliveryId: "42000000-0000-4000-8000-000000000001", leaseToken: "52000000-0000-4000-8000-000000000001" };
    if (name.endsWith("prepare")) return preparation;
    if (name.endsWith("finish")) return "recorded";
    return { status: "acknowledged" };
  };
  const fetcher = async (url, init) => {
    sent++;
    assert.equal(url, "https://graph.facebook.com/v27.0/2031/messages");
    assert.deepEqual(JSON.parse(init.body), { messaging_product: "whatsapp", recipient_type: "individual",
      to: phone, type: "text", text: { body: "Reply", preview_url: false } });
    return Response.json({ messages: [{ id: "wamid.MetaReply=" }] });
  };
  assert.equal(await sendNextWhatsAppReply(account, app.routingKey, graph, rpc, fetcher), "accepted");
  assert.match(calls.at(-2)[1].p_hash, /^[a-f0-9]{64}$/);
  assert.equal(calls.at(-1)[1].p_outcome, "sent");
  for (const status of ["uncertain", "accepted", "unavailable"]) {
    preparation = { status };
    assert.equal(await sendNextWhatsAppReply(account, app.routingKey, graph, rpc, fetcher), status);
  }
  assert.equal(sent, 1);
});

test("rejects ambiguous channel bindings across Meta apps", () => {
  const conflicting = { ...env, second: { ...env.sandbox, accounts: [
    { ...env.sandbox.accounts[0], channelId: "32000000-0000-4000-8000-000000000099" },
  ] } };
  assert.throws(() => parseWhatsAppConfig(JSON.stringify(conflicting)), /SERVICE360_WHATSAPP_CONFIG/);
});

test("only a definitive Graph rate rejection authorizes an automatic retry", async () => {
  const account = app.accounts[0];
  let event;
  await handleWhatsAppWebhook(signed(payload([entry("1081", "2031", { messages: [message()] })])),
    app, async (_account, item) => { event = item; return "accepted"; });
  const graph = { version: "v27.0", accessToken: "test-only" };
  for (const [status, result, ack] of [[429, "retry", "retry"], [400, "failed", "failed"], [500, "uncertain", "failed"], [408, "uncertain", "failed"]]) {
    let acknowledged;
    const rpc = async (name, params) => {
      if (params.p_action === "claim") return { status: "leased", deliveryId: "42000000-0000-4000-8000-000000000001", leaseToken: "52000000-0000-4000-8000-000000000001" };
      if (name.endsWith("prepare")) return { status: "reserved", encryptedRecipient: event.encryptedRecipient, threadId: event.threadId,
        sendBefore: new Date(Date.now() + 60_000).toISOString(), body: "Reply" };
      if (name.endsWith("finish")) { assert.equal(params.p_outcome, result); return "recorded"; }
      acknowledged = params.p_outcome;
      return { status: "acknowledged" };
    };
    assert.equal(await sendNextWhatsAppReply(account, app.routingKey, graph, rpc, async () => new Response(null, { status })), result);
    assert.equal(acknowledged, ack);
  }
});
