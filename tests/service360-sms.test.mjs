import test from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { handleSmsWebhook, normalizeSms, openSmsThread, parseSmsConfig, sealSmsThread, sendNextSmsReply } from "../lib/service360/twilio-sms.ts";

const sid = "AC" + "1".repeat(32), token = "f".repeat(32);
const account = parseSmsConfig(JSON.stringify({ main: { accountSid: sid, authToken: token, number: "+5215500000000",
  callbackUrl: "https://app.test/api/service-360/sms/main", channelId: "32000000-0000-4000-8000-000000000004",
  channelToken: "s360_" + "c".repeat(64), routingKey: "d".repeat(64) } })).get("main");
const form = (extra = {}) => new URLSearchParams({ AccountSid: sid, MessageSid: "SM" + "2".repeat(32), From: "+5215511112222",
  To: "+5215500000000", Body: "Hola\nMi pedido no llegó", NumMedia: "0", ...extra });
const sign = (fields) => createHmac("sha1", token).update(account.callbackUrl + [...fields.keys()].sort().map((k) => k + fields.get(k)).join("")).digest("base64");
const request = (fields, signature = sign(fields)) => new Request(account.callbackUrl, { method: "POST", body: fields.toString(),
  headers: { "content-type": "application/x-www-form-urlencoded", "x-twilio-signature": signature } });

test("config requires the exact callback path", () => {
  assert.throws(() => parseSmsConfig(JSON.stringify({ main: { ...account, callbackUrl: "https://app.test/api/service-360/sms/other" } })));
  assert.equal(parseSmsConfig(undefined).size, 0);
});

test("seals phone numbers per channel and normalizes text", () => {
  const thread = sealSmsThread("+5215511112222", account);
  assert.equal(thread, sealSmsThread("+5215511112222", account));
  assert.ok(!thread.includes("5511112222"));
  assert.equal(openSmsThread(thread, account), "+5215511112222");
  const msg = normalizeSms(form(), account);
  assert.equal(msg.subject, "Hola");
  assert.match(msg.eventId, /^sms:[a-f0-9]{64}$/);
  assert.equal(normalizeSms(form({ Body: "" }), account), null);
  assert.equal(normalizeSms(form({ To: "+5215599999999" }), account), null);
});

test("webhook validates the Twilio signature and answers empty TwiML", async () => {
  const seen = [];
  const ok = await handleSmsWebhook(request(form()), account, async (_, m) => { seen.push(m); return { status: "accepted" }; });
  assert.equal(ok.status, 200);
  assert.match(await ok.text(), /<Response\/>/);
  assert.equal(seen.length, 1);
  assert.equal((await handleSmsWebhook(request(form(), "A".repeat(27) + "="), account, async () => ({ status: "accepted" }))).status, 403);
  assert.equal((await handleSmsWebhook(request(form()), account, async () => ({ status: "rate_limited" }))).status, 429);
  assert.equal((await handleSmsWebhook(request(form()), account, async () => { throw new Error("db"); })).status, 503);
});

test("sends claimed replies through the Messages API", async () => {
  const rpc = async (_, args) => args.p_action === "claim"
    ? { status: "leased", deliveryId: "32000000-0000-4000-8000-00000000000a", leaseToken: "32000000-0000-4000-8000-00000000000b",
        threadId: sealSmsThread("+5215511112222", account), body: "Ya va en camino" }
    : { status: "acknowledged" };
  let sent;
  assert.equal(await sendNextSmsReply(account, rpc, async (url, init) => { sent = { url, body: new URLSearchParams(init.body) };
    return new Response(JSON.stringify({ sid: "SM" + "3".repeat(32) }), { status: 201 }); }), "sent");
  assert.equal(sent.body.get("To"), "+5215511112222");
  assert.equal(sent.body.get("From"), "+5215500000000");
  assert.match(sent.url, /Accounts\/AC1+\/Messages\.json$/);
  assert.equal(await sendNextSmsReply(account, rpc, async () => new Response("{}", { status: 429 })), "retry");
  assert.equal(await sendNextSmsReply(account, rpc, async () => new Response("{}", { status: 400 })), "failed");
});
