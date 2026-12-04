import test from "node:test";
import assert from "node:assert/strict";
import { handleTelegramWebhook, openTelegramThread, parseTelegramConfig, sealTelegramThread, sendNextTelegramReply } from "../lib/service360/telegram.ts";

const config = parseTelegramConfig(JSON.stringify([{
  key: "support", secretToken: "s".repeat(40), botToken: "123456789:" + "A".repeat(35),
  channelId: "32000000-0000-4000-8000-000000000009", channelToken: "s360_" + "c".repeat(64), routingKey: "d".repeat(64),
}]));
const bot = config.get("support");
const update = (extra = {}) => ({ update_id: 1001, message: { message_id: 5, date: 1796000000, text: "Hola, mi pedido no llegó",
  chat: { id: 4242, type: "private" }, from: { id: 4242, is_bot: false }, ...extra } });
const request = (body, secret = "s".repeat(40), type = "application/json") => new Request("https://app.test/api/service-360/telegram/support", {
  method: "POST", headers: { "content-type": type, ...(secret ? { "x-telegram-bot-api-secret-token": secret } : {}) }, body: JSON.stringify(body) });

test("config rejects weak or duplicated settings", () => {
  assert.throws(() => parseTelegramConfig(JSON.stringify([{ key: "x", secretToken: "short", botToken: "1:a", channelId: "x", channelToken: "x", routingKey: "x" }])));
  assert.equal(parseTelegramConfig(undefined).size, 0);
});

test("thread ids are deterministic, opaque, scoped and reversible", () => {
  const a = sealTelegramThread("4242", bot);
  assert.equal(a, sealTelegramThread("4242", bot));
  assert.notEqual(a, sealTelegramThread("4243", bot));
  assert.doesNotMatch(a, /4242/);
  assert.match(a, /^tg:[A-Za-z0-9_-]+$/);
  assert.ok(a.length <= 128);
  assert.equal(openTelegramThread(a, bot), "4242");
  const other = { ...bot, channelId: "32000000-0000-4000-8000-000000000010" };
  assert.throws(() => openTelegramThread(a, other));
  assert.throws(() => openTelegramThread("tg:" + "A".repeat(60), bot));
});

test("webhook authenticates, ingests private text and ignores the rest", async () => {
  const seen = [];
  const ingest = async (_bot, message) => { seen.push(message); return { status: "accepted" }; };
  assert.equal((await handleTelegramWebhook(request(update(), null), bot, ingest)).status, 401);
  assert.equal((await handleTelegramWebhook(request(update(), "x".repeat(40)), bot, ingest)).status, 401);
  assert.equal((await handleTelegramWebhook(request(update(), "s".repeat(40), "text/plain"), bot, ingest)).status, 415);
  assert.equal((await handleTelegramWebhook(request(update()), undefined, ingest)).status, 404);
  const ok = await handleTelegramWebhook(request(update()), bot, ingest);
  assert.equal(ok.status, 200);
  assert.equal(seen[0].eventId, "telegram:1001");
  assert.equal(seen[0].body, "Hola, mi pedido no llegó");
  assert.equal(openTelegramThread(seen[0].threadId, bot), "4242");
  for (const ignored of [update({ chat: { id: -100, type: "group" } }), update({ from: { id: 1, is_bot: true } }),
    update({ text: "/start" }), update({ text: undefined, photo: [] }), { update_id: 7, edited_message: {} }]) {
    assert.equal((await handleTelegramWebhook(request(ignored), bot, ingest)).status, 200);
  }
  assert.equal(seen.length, 1);
  assert.equal((await handleTelegramWebhook(request(update()), bot, async () => { throw new Error("db"); })).status, 503);
  assert.equal((await handleTelegramWebhook(request(update()), bot, async () => ({ status: "rate_limited" }))).status, 429);
  assert.equal((await handleTelegramWebhook(request(update()), bot, async () => ({ status: "unauthorized" }))).status, 503);
});

test("sender claims, posts to the right chat and acknowledges the outcome", async () => {
  const threadId = sealTelegramThread("4242", bot);
  const calls = [];
  const rpc = (claim) => async (name, args) => {
    calls.push([name, args]);
    if (args.p_action === "claim") return claim;
    return { status: "acknowledged" };
  };
  const leased = { status: "leased", deliveryId: "42000000-0000-4000-8000-000000000001", leaseToken: "42000000-0000-4000-8000-000000000002",
    leaseUntil: "2026-12-04T00:00:00Z", threadId, body: "Ya lo revisamos", attempt: 1 };
  const posts = [];
  const fetcher = (status, ok = true) => async (url, init) => { posts.push([String(url), JSON.parse(init.body)]); return new Response(JSON.stringify({ ok }), { status }); };
  assert.equal(await sendNextTelegramReply(bot, rpc(leased), fetcher(200)), "sent");
  assert.match(posts[0][0], /^https:\/\/api\.telegram\.org\/bot123456789:/);
  assert.equal(posts[0][1].chat_id, 4242);
  assert.equal(calls.at(-1)[1].p_outcome, "sent");
  assert.equal(await sendNextTelegramReply(bot, rpc(leased), fetcher(429, false)), "retry");
  assert.equal(await sendNextTelegramReply(bot, rpc(leased), fetcher(403, false)), "failed");
  assert.equal(await sendNextTelegramReply(bot, rpc(leased), async () => { throw new Error("net"); }), "failed");
  assert.equal(await sendNextTelegramReply(bot, rpc({ ...leased, threadId: "tg:" + "B".repeat(60) }), fetcher(200)), "failed");
  assert.equal(await sendNextTelegramReply(bot, rpc({ status: "empty" }), fetcher(200)), "empty");
});
