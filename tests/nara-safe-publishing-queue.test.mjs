import test from "node:test";
import assert from "node:assert/strict";
import {
  duplicateKey, hasDuplicate, requestApproval, approve, revise, schedule, canDispatch,
  beginDispatch, uncertainDispatch, confirmedPublished, confirmedNotPublished, releaseRetry
} from "../lib/nara/publishing-queue.ts";

const at = "2026-11-05T12:00:00.000Z";
function job(overrides = {}) {
  return { id: "p1", workspaceId: "w1", channel: "linkedin", accountId: "a1",
    provider: "buffer", contentHash: "hash", revision: 1, status: "draft",
    dueAt: at, attempts: 0, ...overrides };
}
test("duplicates are scoped by workspace/network/account/content and ignore cancelled", () => {
  const a = job(), b = job({ id: "p2" });
  assert.equal(duplicateKey(a), duplicateKey(b));
  assert.equal(hasDuplicate(a, [b]), true);
  assert.equal(hasDuplicate(a, [job({ ...b, accountId: "a2" })]), false);
  assert.equal(hasDuplicate(a, [job({ ...b, status: "cancelled" })]), false);
});
test("duplicate guard uses same canonical social account across providers", () => {
 const a=job({accountIdentity:"linkedin:garciloga",provider:"buffer"});
 const b=job({id:"p2",accountId:"different_provider_id",accountIdentity:"linkedin:garciloga",provider:"metricool"});
 assert.equal(hasDuplicate(a,[b]),true);
 assert.equal(hasDuplicate(a,[{...b,accountIdentity:"linkedin:another"}]),false);
});
test("no dispatch before approval of exact revision, and edits revoke approval", () => {
  const a = job();
  assert.throws(() => schedule(a), /not_approved/);
  const approved = approve(requestApproval(a), "owner", at);
  const scheduled = schedule(approved);
  assert.equal(canDispatch(scheduled, at), true);
  assert.equal(canDispatch(scheduled, "2026-11-05T11:59:00.000Z"), false);
  const edited = revise(approved, "newhash", at);
  assert.equal(edited.approvedBy, undefined);
  assert.throws(() => schedule(edited), /not_approved/);
});
test("ambiguous response enters reconciliation and cannot be sent twice", () => {
  const scheduled = schedule(approve(requestApproval(job()), "owner", at));
  const sending = beginDispatch(scheduled, at, "2026-11-05T12:05:00.000Z");
  const uncertain = uncertainDispatch(sending);
  assert.equal(canDispatch(uncertain, at), false);
  assert.throws(() => beginDispatch(uncertain, at, "2026-11-05T12:05:00.000Z"), /cannot_dispatch/);
  assert.equal(confirmedPublished(uncertain, {provider:"buffer",providerPostId:"x",providerConfirmedAt:at,retrievedAt:at}).status, "published");
});
test("retry requires confirmed non-publication and uses bounded backoff", () => {
  const sending = beginDispatch(schedule(approve(requestApproval(job()),"owner",at)),at,"2026-11-05T12:05:00.000Z");
  const wait = confirmedNotPublished(sending, at);
  assert.equal(wait.status,"retry_wait");
  assert.throws(() => releaseRetry(wait,at), /retry_not_due/);
  assert.equal(releaseRetry(wait,"2026-11-05T12:01:00.000Z").status,"scheduled");
  assert.equal(confirmedNotPublished({ ...sending, attempts: 3 },at).status,"failed");
});
