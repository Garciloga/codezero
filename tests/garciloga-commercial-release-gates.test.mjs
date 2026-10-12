import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const file = new URL("../docs/operations/drafts/garciloga-commercial-release-gates-20261012.json", import.meta.url);
const gates = JSON.parse(readFileSync(file, "utf8"));
const matrix = readFileSync(new URL("../docs/operations/drafts/garciloga-client-readiness-20261012.md", import.meta.url), "utf8");

const ids = [
  "ACC-01","ACC-02","ACC-03","ACC-04","ACC-05",
  "ACA-01","ACA-02","SUP-01",
  "BILL-01","BILL-02","BILL-03","BILL-04",
  "TEAM-01","STAFF-01","OPS-01","MOB-01","L10N-01"
];

test("the commercial readiness manifest covers exactly the 17 approved acceptance flows", () => {
  assert.equal(gates.acceptance_total, 17);
  assert.equal(gates.gates.length, 17);
  assert.deepEqual(gates.gates.map(entry => entry.id).sort(), ids.sort());
  assert.equal(new Set(gates.gates.map(entry => entry.id)).size, 17);
  for (const id of ids) assert.ok(matrix.includes(id), `missing master-matrix acceptance case ${id}`);
});

test("all release batches have explicit dependencies, owner roles and a separate release state", () => {
  const batches = new Set(gates.batches.map(batch => batch.id));
  assert.equal(batches.size, 6);
  for (const batch of gates.batches) {
    assert.ok(batch.title && batch.owner && batch.window);
    assert.equal(batch.deployment_status, "BLOCKED");
  }
  for (const entry of gates.gates) {
    assert.ok(batches.has(entry.batch));
    assert.ok(entry.exit_criteria.length >= 20);
    assert.ok(["P0","P1"].includes(entry.priority));
  }
});

test("never certify deployment through mere code existence or a synthetic test", () => {
  assert.equal(gates.status, "DRAFT_NOT_DEPLOYABLE");
  assert.equal(gates.approved_for_production, false);
  assert.equal(gates.never_deploy_automatically, true);
  assert.equal(gates.launch_requires_explicit_owner_approval, true);
  assert.equal(gates.rules.production_migrations, false);
  assert.equal(gates.rules.stripe_live_changes, false);
  assert.equal(gates.rules.send_real_emails, false);
  assert.equal(gates.rules.publish_marketing, false);
  assert.equal(gates.certified_end_to_end_count, gates.gates.filter(x => x.status === "APPROVED_E2E").length);
  for (const entry of gates.gates) {
    assert.ok(gates.rules.status_labels.includes(entry.status));
    assert.equal(entry.ready_for_deployment, false);
    if (entry.status === "APPROVED_E2E") {
      assert.ok(entry.evidence.length > 0 && entry.reviewed_by && entry.environment && entry.commit_sha && entry.observed_result,
        `E2E evidence missing for ${entry.id}`);
    }
  }
});
