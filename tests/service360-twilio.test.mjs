import { createHmac } from "node:crypto";
import assert from "node:assert/strict";
import { test } from "node:test";
import { handleTwilioCall, parseTwilioConfig } from "../lib/service360/twilio.ts";

const config = {
  accountSid: "AC" + "a".repeat(32), authToken: "b".repeat(32), number: "+15555550100",
  channelId: "32000000-0000-4000-8000-000000000001", channelToken: "s360_" + "c".repeat(64),
  callbackUrl: "https://sandbox.example.test/api/service-360/twilio/sandbox",
};
const account = parseTwilioConfig(JSON.stringify({ sandbox: config })).get("sandbox");
const values = { AccountSid: config.accountSid, CallSid: "CA" + "d".repeat(32), CallStatus: "completed",
  Direction: "inbound", To: config.number, From: "+15555550120", CallDuration: "42" };

function callback(fields, url = config.callbackUrl, raw) {
  const signature = createHmac("sha1", config.authToken).update(url + Object.keys(fields).sort()
    .map((key) => key + fields[key]).join("")).digest("base64");
  return new Request(config.callbackUrl, { method: "POST", body: raw ?? new URLSearchParams(fields), headers: {
    "content-type": "application/x-www-form-urlencoded", "x-twilio-signature": signature,
  } });
}

test("signed terminal callbacks convey fixed metadata and retain no caller number", async () => {
  const stored = [];
  const receive = async (_account, call) => {
    stored.push(call);
    return { status: stored.length === 1 ? "accepted" : "duplicate" };
  };
  assert.equal((await (await handleTwilioCall(callback(values), account, receive)).json()).status, "accepted");
  assert.equal((await (await handleTwilioCall(callback(values), account, receive)).json()).status, "duplicate");
  assert.deepEqual(stored[0], stored[1]);
  assert.deepEqual(Object.keys(stored[0]), ["reference", "direction", "outcome", "duration"]);
  assert.match(stored[0].reference, /^[\da-f]{64}$/);
  assert.equal(stored[0].duration, 42);
  assert.equal(stored[0].outcome, "answered");
});

test("routing scope, ambiguous form payloads and incorrect signatures never reach persistence", async () => {
  const receive = () => assert.fail("callback must not persist");
  assert.equal((await handleTwilioCall(callback(values), undefined, receive)).status, 404);
  assert.equal((await handleTwilioCall(callback(values, config.callbackUrl + "?other=1"), account, receive)).status, 403);
  assert.equal((await handleTwilioCall(callback({ ...values, AccountSid: "AC" + "f".repeat(32) }), account, receive)).status, 403);
  assert.equal((await handleTwilioCall(callback({ ...values, To: "+15555550850" }), account, receive)).status, 400);
  assert.equal((await handleTwilioCall(callback(values, config.callbackUrl,
    new URLSearchParams({ ...values }).toString() + "&CallStatus=failed"), account, receive)).status, 400);
  assert.equal((await handleTwilioCall(callback({ ...values, CallStatus: "ringing" }), account, receive)).status, 200);
  assert.equal((await handleTwilioCall(callback({ ...values, CallDuration: "99999" }), account, receive)).status, 400);
});
