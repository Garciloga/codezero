import test from "node:test";
import assert from "node:assert/strict";
import {
  planHrLifecycleChange, HrLifecycleContractError,
} from "../lib/hr-employees/lifecycle-contract.ts";

const uuid = n => "00000000-0000-4000-8000-" + String(n).padStart(12, "0");
const organizationId = uuid(10), employeeId = uuid(11), identityUserId = uuid(12);
const eventId = uuid(13), signalId = uuid(14);
const employee = (status, version, licenseReleaseOnRenewal) =>
  ({ id: employeeId, organizationId, status, version, licenseReleaseOnRenewal });
const change = (action, version) =>
  ({ id: eventId, organizationId, employeeId, action, version });
const signal = (event) =>
  ({ id: signalId, organizationId, employeeId, sourceEventId: eventId, event });

test("termination yields a pending organization-scoped access request and renewal-only license signal", () => {
  const decision = planHrLifecycleChange(
    employee("inactive", 7, true),
    change("terminated", 7),
    signal("release_at_renewal"),
    identityUserId,
  );
  assert.equal(decision.status, "current");
  assert.equal(decision.identity?.action, "request_suspension");
  assert.equal(decision.identity?.identityUserId, identityUserId);
  assert.equal(decision.identity?.requestId, eventId);
  assert.equal(decision.license?.action, "release_at_renewal");
  assert.equal(decision.license?.signalId, signalId);
  assert.doesNotMatch(JSON.stringify(decision), /charge|price|checkout|email/i);
});
test("reactivation cancels pending license release and only requests access review", () => {
  const result = planHrLifecycleChange(
    employee("active", 8, false), change("reactivated", 8),
    signal("cancel_release"), identityUserId,
  );
  assert.equal(result.identity?.action, "request_access_review");
  assert.equal(result.license?.action, "cancel_release");
  assert.equal(result.identity?.employeeVersion, 8);
});
test("stale deactivation after reactivation cannot trigger identity suspension", () => {
  const result = planHrLifecycleChange(
    employee("active", 9, false), change("terminated", 8),
    signal("release_at_renewal"), identityUserId,
  );
  assert.deepEqual(result, {status:"stale",identity:null,license:null});
});
test("even if version matches, mismatch with current employment status fails closed", () => {
  const result = planHrLifecycleChange(
    employee("active", 7, false), change("terminated", 7),
    signal("release_at_renewal"), identityUserId,
  );
  assert.equal(result.status,"stale");
  assert.equal(result.identity,null);
});
test("unlinked employee never produces an identity request", () => {
  const result = planHrLifecycleChange(
    employee("inactive",7,true), change("terminated",7),
    signal("release_at_renewal"), null,
  );
  assert.equal(result.identity,null);
  assert.equal(result.license?.action,"release_at_renewal");
});
test("cross-tenant event or mismatched license source cannot yield a valid signal", () => {
  for(const modified of [
    {event:{...change("terminated",7),organizationId:uuid(99)}},
    {signal:{...signal("release_at_renewal"),organizationId:uuid(99)}},
    {signal:{...signal("release_at_renewal"),sourceEventId:uuid(99)}},
    {event:{...change("terminated",7),employeeId:uuid(99)}},
  ]) {
    assert.throws(
      () => planHrLifecycleChange(
        employee("inactive",7,true),
        modified.event ?? change("terminated",7),
        modified.signal ?? signal("release_at_renewal"), identityUserId,
      ), e=>e instanceof HrLifecycleContractError &&
        e.code==="HR_LIFECYCLE_INVALID_SCOPE",
    );
  }
});
test("unknown identity ids, incorrect actions and license mismatch are rejected", () => {
  assert.throws(() => planHrLifecycleChange(
    employee("inactive",7,true),change("terminated",7),
    signal("cancel_release"),identityUserId,
  ), /HR_LIFECYCLE_EVENT_MISMATCH/);
  assert.throws(() => planHrLifecycleChange(
    employee("inactive",7,true),change("updated",7),
    signal("release_at_renewal"),identityUserId,
  ), /HR_LIFECYCLE_INVALID_ACTION/);
  assert.throws(() => planHrLifecycleChange(
    employee("inactive",7,true),change("terminated",7),
    signal("release_at_renewal"),"not-a-uuid",
  ), /HR_LIFECYCLE_INVALID_IDENTITY/);
});
test("same source event yields stable keys for idempotent consumer retries", () => {
  const get=()=>planHrLifecycleChange(employee("inactive",7,true),
    change("terminated",7),signal("release_at_renewal"),identityUserId);
  assert.deepEqual(get(),get());
});

test("a normal job-title edit after reactivation must NOT suppress pending license cancellation", () => {
  const result = planHrLifecycleChange(
    employee("active", 9, false),
    change("reactivated", 8),
    signal("cancel_release"),
    identityUserId,
    8,
  );
  assert.equal(result.status, "current");
  assert.equal(result.license?.action, "cancel_release");
  assert.equal(result.identity?.action, "request_access_review");
});
test("a subsequent new termination makes an earlier reactivation obsolete", () => {
  const result = planHrLifecycleChange(
    employee("inactive", 12, true),
    change("reactivated", 8),
    signal("cancel_release"),
    identityUserId,
    12,
  );
  assert.deepEqual(result, {status:"stale",identity:null,license:null});
});
test("missing transition evidence fails closed instead of guessing when the record changed", () => {
  const result = planHrLifecycleChange(
    employee("active", 9, false),
    change("reactivated", 8),
    signal("cancel_release"),
    identityUserId,
  );
  assert.equal(result.status, "stale");
  assert.throws(() => planHrLifecycleChange(
    employee("active",9,false),change("reactivated",8),
    signal("cancel_release"),identityUserId,10,
  ), /HR_LIFECYCLE_INVALID_SCOPE/);
});
