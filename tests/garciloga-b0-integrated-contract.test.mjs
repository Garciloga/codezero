import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";

const read = path => readFileSync(new URL(path, import.meta.url), "utf8");

test("B0 integrated login retains the role-home path and secure recovery", () => {
  const login = read("../app/(public)/login/page.tsx");
  const roleHome = read("../app/inicio/page.tsx");

  // PR #64 sends users to /inicio; PR #66 protects password reset messages.
  assert.match(login, /router\.push\(["']\/inicio["']\)/);
  assert.match(login, /accountRecoveryNeutralConfirmation/);
  assert.match(login, /accountEmailFailureMessage\(result\.error, "signup"\)/);
  assert.match(login, /resetPasswordForEmail/);
  assert.match(roleHome, /if \(!user\) redirect\(['"]\/login['"]\)/);
  assert.match(roleHome, /GARCILOGA_ROLE_HOME !== '1'/);
  assert.match(roleHome, /redirect\(['"]\/dashboard['"]\)/);
});

test("B0 commercial gates cannot be labeled ready without verifiable evidence", () => {
  const manifest = JSON.parse(read("../docs/operations/drafts/garciloga-commercial-release-gates-20261012.json"));
  assert.equal(manifest.gates.length, manifest.acceptance_total);
  assert.equal(new Set(manifest.gates.map(gate => gate.id)).size, manifest.acceptance_total);
  assert.equal(manifest.launch_requires_explicit_owner_approval, true);
  assert.equal(manifest.never_deploy_automatically, true);
  const approved = manifest.gates.filter(gate => gate.status === "APPROVED_E2E");
  assert.equal(approved.length, manifest.certified_end_to_end_count);
  for (const gate of manifest.gates) {
    assert.ok(["PENDING", "IN_TEST", "APPROVED_E2E"].includes(gate.status), gate.id);
    if (gate.status !== "APPROVED_E2E") {
      assert.equal(gate.ready_for_deployment, false, gate.id);
    } else {
      assert.ok(gate.environment && gate.commit_sha && gate.observed_result && gate.reviewed_by, gate.id);
      assert.ok(Array.isArray(gate.evidence) && gate.evidence.length > 0, gate.id);
    }
  }
});

test("B0 keeps GRC draft implementation and client-access protections in one tree", () => {
  const grc = read("../lib/grc-draft-trusted-boundary.ts");
  const email = read("../lib/account-email-feedback.ts");
  assert.ok(grc.length > 0);
  assert.match(email, /accountEmailRateLimited/);
  assert.match(email, /accountRecoveryNeutralConfirmation/);
  assert.match(email, /status === 429/);
});
