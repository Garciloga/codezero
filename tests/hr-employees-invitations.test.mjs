import test from "node:test";
import assert from "node:assert/strict";
import { queueHrInvitationRequests } from "../lib/hr-employees/invitations.ts";
import { HrError } from "../lib/hr-employees/domain.ts";
const a = "00000000-0000-4000-8000-000000000001";
const org = "00000000-0000-4000-8000-000000000011";
const actor = { userId: a, organizationId: org, active: true, permissions: ["hr:invite"] };
const row = { employeeId: "00000000-0000-4000-8000-000000000021", email: "ana@example.com", requestId: "00000000-0000-4000-8000-000000000031" };

test("mock identity receives tenant-scoped idempotent request, never a delivery claim", async () => {
  const incoming = [];
  const gateway = { async enqueueRequests(requests) {
    incoming.push(...requests);
    return requests.map(req => ({ requestId: req.requestId, status: "queued" }));
  } };
  const receipts = await queueHrInvitationRequests(actor, org, [row], gateway);
  assert.equal(incoming.length, 1);
  assert.equal(incoming[0].organizationId, org);
  assert.deepEqual(receipts, [{ requestId: row.requestId, status: "queued" }]);
  // Queue acceptance is not email delivery or a verified account.
  assert.ok(!JSON.stringify(receipts).includes("delivered"));
});
test("unauthorized or malformed batches do not call identity", async () => {
  let calls = 0;
  const gateway = { async enqueueRequests() { calls++; return []; } };
  await assert.rejects(() => queueHrInvitationRequests({ ...actor, active: false }, org, [row], gateway), HrError);
  await assert.rejects(() => queueHrInvitationRequests(actor, org, [row, row], gateway), HrError);
  await assert.rejects(() => queueHrInvitationRequests(actor, org, [], gateway), HrError);
  await assert.rejects(() => queueHrInvitationRequests(actor, org, [{ ...row, email: "bad" }], gateway), HrError);
  await assert.rejects(() => queueHrInvitationRequests(actor, org, [
    row, { ...row, requestId: "00000000-0000-4000-8000-000000000032" },
  ], gateway), HrError);
  await assert.rejects(() => queueHrInvitationRequests(actor, org, [
    { ...row, employeeId: "not-a-uuid" },
  ], gateway), HrError);
  await assert.rejects(() => queueHrInvitationRequests(actor, org, [
    { ...row, requestId: "not-a-uuid" },
  ], gateway), HrError);
  await assert.rejects(() => queueHrInvitationRequests(actor, org, [
    { ...row, email: "ANA@example.com" },
  ], gateway), HrError);
  await assert.rejects(() => queueHrInvitationRequests(actor, org, [
    { ...row, email: "a".repeat(250) + "@example.com" },
  ], gateway), HrError);
  assert.equal(calls, 0);
});
test("unknown or duplicated identity receipts fail closed", async () => {
  for (const receipts of [[], [{ requestId: "other", status: "queued" }],
    [{ requestId: row.requestId, status: "sent" }]]) {
    await assert.rejects(() => queueHrInvitationRequests(actor, org, [row],
      { async enqueueRequests() { return receipts; } }), e =>
        e instanceof HrError && e.code === "HR_IDENTITY_CONTRACT_FAILED");
  }
});
