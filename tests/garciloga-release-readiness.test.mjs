import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { auditCommercialReadiness, RELEASE_COHORTS, hasQualifiedEvidence, isExactCleanCheckout } from "../lib/garciloga-release-readiness.mjs";

const original = JSON.parse(readFileSync(new URL("../docs/operations/drafts/garciloga-commercial-release-gates-20261012.json", import.meta.url)));
const copy = value => JSON.parse(JSON.stringify(value));
const allPending = () => {
  const manifest = copy(original);
  for (const gate of manifest.gates) {
    gate.status = "PENDING";
    gate.evidence = [];
    gate.reviewed_by = null;
    gate.environment = null;
    gate.commit_sha = null;
    gate.observed_result = null;
    gate.ready_for_deployment = false;
  }
  manifest.certified_end_to_end_count = 0;
  return manifest;
};
const evidence = (gate) => {
  gate.status = "APPROVED_E2E";
  gate.environment = "isolated-staging";
  gate.commit_sha = "a".repeat(40);
  gate.reviewed_by = "Human QA reviewer";
  gate.observed_result = "Test scenario passed, reviewed and approved";
  gate.evidence = ["https://github.com/Garciloga/codezero/actions/runs/123"];
};
test("current manifest is coherent and auditable without assuming a permanent 0/17", () => {
  const result = auditCommercialReadiness(original);
  assert.equal(result.valid_manifest, true, result.errors.join(", "));
  assert.equal(result.approved_end_to_end, original.certified_end_to_end_count);
  assert.equal(result.cohorts.pilot.total, 8);
  assert.equal(result.cohorts.paid.total, 12);
  assert.equal(result.cohorts.enterprise.total, 14);
  assert.equal(result.cohorts.full.total, 17);
  assert.equal(result.authorized_for_release, false);
});
test("cohort requirements contain all prerequisites and no missing member", () => {
  for (const [name, requirements] of Object.entries(RELEASE_COHORTS)) {
    assert.equal(new Set(requirements).size, requirements.length, name);
    assert.ok(requirements.every(id => RELEASE_COHORTS.full.includes(id)));
  }
  assert.ok(RELEASE_COHORTS.paid.every(id => RELEASE_COHORTS.enterprise.includes(id)));
  assert.ok(RELEASE_COHORTS.enterprise.every(id => RELEASE_COHORTS.full.includes(id)));
});
test("a full evidence packet passes proof audit without ever authorizing deployment", () => {
  const manifest = allPending();
  manifest.gates.forEach(evidence);
  manifest.certified_end_to_end_count = 17;
  const result = auditCommercialReadiness(manifest);
  assert.equal(result.valid_manifest, true, result.errors.join(", "));
  assert.equal(result.cohorts.pilot.evidence_complete, true);
  assert.equal(result.cohorts.paid.evidence_complete, true);
  assert.equal(result.cohorts.full.evidence_complete, true);
  assert.equal(result.authorized_for_release, false);
});
test("rejects synthetically approved gates without evidence or with a stale count", () => {
  const manifest = allPending();
  manifest.gates[0].status = "APPROVED_E2E";
  let result = auditCommercialReadiness(manifest);
  assert.equal(result.valid_manifest, false);
  assert.equal(result.approved_end_to_end, 0);
  assert.equal(result.cohorts.pilot.evidence_complete, false);
  evidence(manifest.gates[0]);
  result = auditCommercialReadiness(manifest);
  assert.equal(result.valid_manifest, false, "stale summary count must fail closed");
  manifest.certified_end_to_end_count = 1;
  assert.equal(auditCommercialReadiness(manifest).valid_manifest, true);
});
test("does not accept incomplete, synthetic, production or malformed QA evidence", () => {
  const gate = copy(original.gates[0]);
  evidence(gate);
  assert.equal(hasQualifiedEvidence(gate), true);
  gate.environment = "production";
  assert.equal(hasQualifiedEvidence(gate), false);
  gate.environment = "isolated-staging";
  gate.commit_sha = "12345";
  assert.equal(hasQualifiedEvidence(gate), false);
  gate.commit_sha = "b".repeat(40);
  gate.evidence = ["manual notes only"];
  assert.equal(hasQualifiedEvidence(gate), false);
  gate.evidence = [];
  assert.equal(hasQualifiedEvidence(gate), false);
});

test("release evidence links require valid HTTPS URLs or bounded artifact references", () => {
  const gate = copy(original.gates[0]);
  evidence(gate);
  for (const good of [
    "https://github.com/Garciloga/codezero/actions/runs/123",
    "https://example.test/evidence/report.pdf",
    "artifact:qa/browser-report.json",
    { url: "https://example.test/qa/summary" },
    { link: "artifact:qa/evidence-123" }
  ]) {
    gate.evidence = [good];
    assert.equal(hasQualifiedEvidence(gate), true, JSON.stringify(good));
  }
  for (const bad of [
    "https://", "https://?query=missing-host", "http://example.test/qa",
    ["https://tester:", "f", "oo@example.test/qa"].join(""), "https://localhost/qa",
    "https://lab.localhost/qa", "https://example.test/qa with spaces",
    " https://example.test/qa", "artifact:", "artifact:../secrets",
    "artifact:qa/../secrets", "artifact:unbounded text", "artifact:".concat("a".repeat(210)),
    { url: "https://" }, { link: "" }, null
  ]) {
    gate.evidence = [bad];
    assert.equal(hasQualifiedEvidence(gate), false, JSON.stringify(bad));
  }
  gate.evidence = ["https://example.test/evidence", "artifact:"];
  assert.equal(hasQualifiedEvidence(gate), false, "every link must be valid");
  const manifest = allPending();
  evidence(manifest.gates[0]);
  manifest.gates[0].evidence = ["https://"];
  manifest.certified_end_to_end_count = 1;
  const audit = auditCommercialReadiness(manifest);
  assert.equal(audit.valid_manifest, false);
  assert.equal(audit.approved_end_to_end, 0);
  assert.equal(audit.authorized_for_release, false);
});

test("rejects duplicates, extra IDs, invalid statuses and missing gates", () => {
  const manifest = allPending();
  manifest.gates.push(copy(manifest.gates[0]));
  assert.equal(auditCommercialReadiness(manifest).valid_manifest, false);
  manifest.gates.pop();
  manifest.gates[0].id = "BAD-999";
  assert.equal(auditCommercialReadiness(manifest).valid_manifest, false);
  manifest.gates[0].id = original.gates[0].id;
  manifest.gates[0].status = "AUTOMATICALLY_APPROVED";
  assert.equal(auditCommercialReadiness(manifest).valid_manifest, false);
});

test("binds every approved E2E gate to the exact candidate SHA", () => {
  const manifest = allPending();
  manifest.gates.forEach(evidence);
  manifest.certified_end_to_end_count = 17;
  const matching = auditCommercialReadiness(manifest, { expectedCommitSha: "a".repeat(40) });
  assert.equal(matching.valid_manifest, true, matching.errors.join(", "));
  assert.equal(matching.approved_end_to_end, 17);
  assert.equal(matching.cohorts.pilot.evidence_complete, true);
  assert.equal(matching.authorized_for_release, false);
  const stale = auditCommercialReadiness(manifest, { expectedCommitSha: "b".repeat(40) });
  assert.equal(stale.valid_manifest, false);
  assert.equal(stale.approved_end_to_end, 0);
  assert.equal(stale.cohorts.pilot.evidence_complete, false);
  assert.equal(stale.authorized_for_release, false);
  manifest.gates[0].commit_sha = "b".repeat(40);
  const mixed = auditCommercialReadiness(manifest, { expectedCommitSha: "a".repeat(40) });
  assert.equal(mixed.valid_manifest, false);
  assert.equal(mixed.approved_end_to_end, 16);
});
test("fails closed with malformed candidate SHA, even when all evidence is syntactically complete", () => {
  const manifest = allPending();
  manifest.gates.forEach(evidence);
  manifest.certified_end_to_end_count = 17;
  const result = auditCommercialReadiness(manifest, { expectedCommitSha: "abc123" });
  assert.equal(result.valid_manifest, false);
  assert.equal(result.approved_end_to_end, 0);
  assert.equal(result.cohorts.full.evidence_complete, false);
  assert.equal(result.authorized_for_release, false);
});

test("cohort evidence audit requires the exact clean locally checked-out commit", () => {
  const sha = "a".repeat(40);
  const valid = { expectedCommitSha: sha, actualCommitSha: sha, porcelainStatus: "" };
  assert.equal(isExactCleanCheckout(valid), true);
  assert.equal(isExactCleanCheckout({ ...valid, actualCommitSha: sha.toUpperCase() }), true);
  assert.equal(isExactCleanCheckout({ ...valid, actualCommitSha: "b".repeat(40) }), false);
  assert.equal(isExactCleanCheckout({ ...valid, expectedCommitSha: sha.slice(0, 12) }), false);
  assert.equal(isExactCleanCheckout({ ...valid, actualCommitSha: "invalid" }), false);
  assert.equal(isExactCleanCheckout({ ...valid, porcelainStatus: " M src/changed.ts\\n" }), false);
  assert.equal(isExactCleanCheckout({ ...valid, porcelainStatus: "?? untracked-file.txt\\n" }), false);
  assert.equal(isExactCleanCheckout({ ...valid, porcelainStatus: null }), false);
});
