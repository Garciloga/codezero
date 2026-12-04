import test from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { handleMessengerWebhook, normalizeMessengerPayload, openMessengerThread, parseMessengerConfig,
  sendNextMessengerReply, sealMessengerThread, verifyMessengerWebhook } from "../lib/service360/messenger.ts";

const page = parseMessengerConfig(JSON.stringify([{ key: "p", appSecret: "a".repeat(32), verifyToken: "v".repeat(40),
  pageId: "1234567890", pageToken: "T".repeat(60), channelId: "32000000-0000-4000-8000-000000000002",
  channelToken: "s360_" + "c".repeat(64), routingKey: "d".repeat(64) }])).get("p");
const payload = (messaging) => ({ object: "page", entry: [{ id: "1234567890", messaging }] });
const msg = (text, extra = {}) => ({ sender: { id: "55555555" }, recipient: { id: "1234567890" }, message: { mid: "m_abc1", text, ...extra } });
const signed = (body) => new Request("https://x.test/api", { method: "POST", body,
  headers: { "content-type": "application/json", "x-hub-signature-256": "sha256=" + createHmac("sha256", page.appSecret).update(body).digest("hex") } });

test("config rejects malformed entries and seals PSIDs deterministically", () => {
  assert.throws(() => parseMessengerConfig('[{"key":"x"}]'));
  const thread = sealMessengerThread("55555555", page);
  assert.equal(thread, sealMessengerThread("55555555", page));
  assert.match(thread, /^fb:[A-Za-z0-9_-]+$/);
  assert.ok(!thread.includes("55555555"));
  assert.equal(openMessengerThread(thread, page), "55555555");
});

test("normalizes only inbound text for this page", () => {
  const out = normalizeMessengerPayload(payload([msg("Hola\nNecesito ayuda"), msg("eco", { is_echo: true }),
    { ...msg("x"), message: { mid: "m_2", attachments: [{}] } }]), page);
  assert.equal(out.length, 1);
  assert.equal(out[0].subject, "Hola");
  assert.match(out[0].eventId, /^fb:[a-f0-9]{64}$/);
  assert.equal(normalizeMessengerPayload({ object: "user" }, page), null);
});

test("webhook verifies signature and challenge", async () => {
  const ok = verifyMessengerWebhook(new Request(`https://x.test/?hub.mode=subscribe&hub.verify_token=${"v".repeat(40)}&hub.challenge=42`), page);
  assert.equal(await ok.text(), "42");
  assert.equal(verifyMessengerWebhook(new Request("https://x.test/?hub.mode=subscribe&hub.verify_token=no&hub.challenge=1"), page).status, 403);
  const body = JSON.stringify(payload([msg("Hola")]));
  const seen = [];
  assert.equal((await handleMessengerWebhook(signed(body), page, async (_, m) => { seen.push(m); return { status: "accepted" }; })).status, 200);
  assert.equal(seen.length, 1);
  const bad = new Request("https://x.test", { method: "POST", body, headers: { "content-type": "application/json", "x-hub-signature-256": "sha256=" + "0".repeat(64) } });
  assert.equal((await handleMessengerWebhook(bad, page, async () => ({ status: "accepted" }))).status, 403);
  assert.equal((await handleMessengerWebhook(signed(body), page, async () => ({ status: "rate_limited" }))).status, 503);
});

test("sends a claimed reply and acknowledges the outcome", async () => {
  const calls = [];
  const rpc = async (_, args) => { calls.push(args.p_action); return args.p_action === "claim"
    ? { status: "leased", deliveryId: "32000000-0000-4000-8000-00000000000a", leaseToken: "32000000-0000-4000-8000-00000000000b",
        threadId: sealMessengerThread("55555555", page), body: "Gracias" }
    : { status: "acknowledged" }; };
  let sent;
  const result = await sendNextMessengerReply(page, "v21.0", rpc, async (url, init) => { sent = { url, body: JSON.parse(init.body) };
    return new Response(JSON.stringify({ message_id: "m1" }), { status: 200 }); });
  assert.equal(result, "sent");
  assert.deepEqual(calls, ["claim", "ack"]);
  assert.equal(sent.body.recipient.id, "55555555");
  assert.match(sent.url, /graph\.facebook\.com\/v21\.0\/1234567890\/messages$/);
  assert.equal(await sendNextMessengerReply(page, "v21.0", rpc, async () => new Response("{}", { status: 503 })), "retry");
  assert.equal(await sendNextMessengerReply(page, "v21.0", rpc, async () => { throw new Error("net"); }), "failed");
});

test("instagram accounts use their own object, id and thread prefix", () => {
  const ig = parseMessengerConfig(JSON.stringify([{ key: "i", appSecret: "a".repeat(32), verifyToken: "v".repeat(40),
    pageId: "1234567890", pageToken: "T".repeat(60), instagramId: "17841400000000", channelId: "32000000-0000-4000-8000-000000000003",
    channelToken: "s360_" + "c".repeat(64), routingKey: "d".repeat(64) }])).get("i");
  const ev = { sender: { id: "66666666" }, recipient: { id: "17841400000000" }, message: { mid: "aWdfZAG1", text: "Hola por Instagram" } };
  const out = normalizeMessengerPayload({ object: "instagram", entry: [{ id: "17841400000000", messaging: [ev,
    { ...ev, sender: { id: "17841400000000" } }] }] }, ig);
  assert.equal(out.length, 1);
  assert.match(out[0].threadId, /^ig:/);
  assert.match(out[0].eventId, /^ig:[a-f0-9]{64}$/);
  assert.equal(openMessengerThread(out[0].threadId, ig), "66666666");
  assert.throws(() => openMessengerThread(out[0].threadId, page));
  assert.equal(normalizeMessengerPayload({ object: "page", entry: [] }, ig), null);
  assert.throws(() => parseMessengerConfig(JSON.stringify([{ ...JSON.parse('{}'), key: "x", instagramId: "abc" }])));
});
