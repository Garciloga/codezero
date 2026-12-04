import { createHmac } from "node:crypto";
import assert from "node:assert/strict";
import test from "node:test";
import { ATTACHMENT_ONLY_BODY, handleResendServiceWebhook, openEmailRouting, parseResendConfig, resendHtmlText } from "../lib/service360/resend.ts";
import { sendNextResendReply } from "../lib/service360/resend-send.ts";

const key = Buffer.alloc(32, 37);
const channelId = "32000000-0000-4000-8000-000000000001";
const emailId = "32000000-0000-4000-8000-000000000002";
const deliveryId = "42000000-0000-4000-8000-000000000001";
const config = parseResendConfig(JSON.stringify({
  webhookSecret: "whsec_" + key.toString("base64"), routingKey: "d".repeat(64),
  accounts: [{ channelId, channelToken: "s360_" + "e".repeat(64),
    mailbox: "support@qa.example.test", sendFrom: "reply@qa.example.test" }],
}));
const account = config.accounts[0];

function webhook(data, tamper = "", timestamp = Math.floor(Date.now() / 1000)) {
  const text = JSON.stringify(data);
  const id = "msg_ResendFixture";
  const mac = createHmac("sha256", key).update(`${id}.${timestamp}.${text}`).digest("base64");
  return new Request("https://service360.example.test/api/service-360/resend", {
    method: "POST",
    headers: { "content-type": "application/json", "svix-id": id,
      "svix-timestamp": String(timestamp), "svix-signature": "v1," + mac },
    body: text + tamper,
  });
}
const message = (to = [account.mailbox]) => ({ type: "email.received", data: { email_id: emailId, to } });
const detail = (args = {}) => ({ id: emailId, to: [account.mailbox], from: "Client <client@example.test>",
  message_id: "<message-1@mail.example.test>", subject: "Question\r\nBcc: ignored",
  text: "Hello", html: "<script>not used</script>", headers: { references: "<old1@mail> <old2@mail>", "in-reply-to": "<last@mail>" }, ...args });

test("authenticates Svix before retrieval and discards invalid, expired or unknown routing", async () => {
  let fetched = 0;
  let writes = 0;
  const retrieve = async () => { fetched += 1; return detail(); };
  const process = async () => { writes += 1; return "accepted"; };
  assert.equal((await handleResendServiceWebhook(webhook(message(), " "), config, retrieve, process)).status, 403);
  assert.equal((await handleResendServiceWebhook(webhook(message(), "", Math.floor(Date.now() / 1000) - 400), config, retrieve, process)).status, 403);
  assert.equal((await handleResendServiceWebhook(webhook(message(["other@qa.example.test"])), config, retrieve, process)).status, 200);
  assert.equal(fetched, 0);
  assert.equal(writes, 0);
});

test("isolates account and alias, encrypts recipient and normalizes headers without using HTML", async () => {
  const events = [];
  const capture = async (event) => { events.push(event); return "accepted"; };
  await handleResendServiceWebhook(webhook(message()), config, async () => detail(), capture);
  const event = events[0];
  assert.equal(event.body, "Hello");
  assert.equal(event.subject, "Question Bcc: ignored");
  assert.equal(event.references.length, 3);
  assert.equal(JSON.stringify(event).includes("client@example.test"), false);
  const routing = openEmailRouting(account, config.routingKey, event.threadId, event.envelope);
  assert.equal(routing.to, "client@example.test");
  assert.equal(routing.parent, "<message-1@mail.example.test>");
  assert.throws(() => openEmailRouting(account, config.routingKey, "email:" + "0".repeat(32), event.envelope));
  const alias = [routing.replyTo];
  await handleResendServiceWebhook(webhook(message(alias)), config, async () => detail({ to: alias }), capture);
  assert.equal(events[1].replyThreadId, event.threadId);
  await handleResendServiceWebhook(webhook(message(alias)), config, async () => detail(), capture);
  await handleResendServiceWebhook(webhook(message()), config, async () => detail({ text: null }), capture);
  await handleResendServiceWebhook(webhook(message()), config, async () => detail({ headers: { "Auto-Submitted": "auto-replied" } }), capture);
  assert.equal(events.length, 2);
});

test("correlates receipts through signed account and delivery tags", async () => {
  const events = [];
  const capture = async (event) => { events.push(event); return "recorded"; };
  const rawReceipt = { type: "email.delivered", data: { email_id: emailId, message_id: "<out@example.test>" } };
  await handleResendServiceWebhook(webhook(rawReceipt), config, assert.fail, capture);
  const tags = { service360_channel: channelId, service360_delivery: deliveryId };
  const response = await handleResendServiceWebhook(webhook({ ...rawReceipt, data: { ...rawReceipt.data, tags } }), config, assert.fail, capture);
  assert.equal(response.status, 200);
  assert.equal(events.length, 1);
  assert.equal(events[0].state, "delivered");
  assert.equal(events[0].deliveryId, deliveryId);
  assert.match(events[0].messageHash, /^[a-f0-9]{64}$/);
});

test("sends one fixed idempotent provider payload and never sends beyond the reservation deadline", async () => {
  let received;
  await handleResendServiceWebhook(webhook(message()), config, async () => detail(), async (event) => { received = event; return "accepted"; });
  const requests = [];
  let deadline = new Date(Date.now() + 60_000).toISOString();
  let acknowledgement;
  const rpc = async (name, parameters) => {
    if (parameters.p_action === "claim") return { status: "leased", deliveryId, leaseToken: emailId };
    if (name.endsWith("prepare")) return { status: "reserved", threadId: received.threadId, envelope: received.envelope, body: "Reply", sendBefore: deadline };
    if (name.endsWith("finish")) return "recorded";
    acknowledgement = parameters.p_outcome;
    return { status: "acknowledged" };
  };
  const fetcher = async (url, init) => {
    requests.push({ url, key: init.headers["Idempotency-Key"], body: JSON.parse(init.body) });
    if (requests.length === 1) throw new Error("Ambiguous network result");
    return Response.json({ id: emailId });
  };
  assert.equal(await sendNextResendReply(account, config.routingKey, "fixture", rpc, fetcher), "retry");
  assert.equal(acknowledgement, "retry");
  assert.equal(await sendNextResendReply(account, config.routingKey, "fixture", rpc, fetcher), "accepted");
  assert.equal(acknowledgement, "sent");
  assert.deepEqual(requests[0], requests[1]);
  assert.equal(requests[0].body.headers["In-Reply-To"], "<message-1@mail.example.test>");
  assert.equal(requests[0].body.to[0], "client@example.test");
  deadline = new Date(Date.now() - 60_000).toISOString();
  assert.equal(await sendNextResendReply(account, config.routingKey, "fixture", rpc, fetcher), "retry");
  assert.equal(requests.length, 2);
});

test("extracts text from HTML-only mail without loading or executing content", async () => {
  const events = [];
  const html = '<html><head><title>Hidden</title></head><body><p>Hello &amp; world</p><script>secret()</script><img src="https://example.test/pixel"><div>Next &#x41;</div></body></html>';
  await handleResendServiceWebhook(webhook(message()), config, async () => detail({ text: null, html }), async (event) => { events.push(event); return "accepted"; });
  assert.equal(events.length, 1);
  assert.equal(events[0].body, "Hello & world\n\nNext A");
  assert.equal(resendHtmlText("<script>secret()</script>"), "");
  assert.equal(resendHtmlText("<p broken"), "");
  assert.equal(resendHtmlText("x".repeat(512 * 1024 + 1)), "");
  assert.equal(resendHtmlText("<p>&lt;b&gt;</p>"), "<b>");
});

test("HTML extraction handles malformed and hostile markup conservatively", () => {
  assert.equal(resendHtmlText('<p onclick="x()">Hi<style>p{}</style> there</p>'), "Hi there");
  assert.equal(resendHtmlText("<svg><script>a()</script></svg>Visible"), "Visible");
  assert.equal(resendHtmlText("<!-- hidden --><p>Shown</p>"), "Shown");
  assert.equal(resendHtmlText("&#0;&#xD800;&#x110000;ok"), "ok");
  assert.equal(resendHtmlText(42), "");
  assert.equal(resendHtmlText("<a href='javascript:alert(1)'>link</a>"), "link");
});

test("PDF-only mail opens a ticket with a neutral marker; other files are ignored", async () => {
  const events = [];
  const push = async (event) => { events.push(event); return "accepted"; };
  const pdf = [{ id: "00000000-0000-4000-8000-000000000001", filename: "factura.pdf", content_type: "application/pdf" }];
  await handleResendServiceWebhook(webhook(message()), config, async () => detail({ text: "", html: null, attachments: pdf }), push);
  assert.equal(events.length, 1);
  assert.equal(events[0].body, ATTACHMENT_ONLY_BODY);
  const zip = [{ id: "00000000-0000-4000-8000-000000000002", filename: "a.zip", content_type: "application/zip" }];
  await handleResendServiceWebhook(webhook(message()), config, async () => detail({ text: "", html: null, attachments: zip }), push);
  assert.equal(events.length, 1);
});
