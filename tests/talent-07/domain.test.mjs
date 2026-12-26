import test from "node:test";
import assert from "node:assert/strict";
import {
  validateCommand,
  validateTerms,
} from "../../lib/talent/hiring/contracts.ts";
import {
  simulationCard,
  assessmentCard,
} from "../../lib/talent/hiring/adapters.ts";
import { messages } from "../../lib/talent/hiring/i18n.ts";
const id = "00000000-0000-4000-8000-000000000001";
const terms = {
  salary_cents: 1200000,
  currency: "MXN",
  start_date: "2027-01-01",
  expires_at: "2026-12-01T12:00:00Z",
  conditions: "Subject to agreed conditions",
  legal_version: "draft-legal-1",
};
test("offer command validates versions, identity and allowlists conditions", () => {
  const c = {
    offerId: id,
    applicationId: id,
    requestId: id,
    expectedVersion: 0,
    termsVersion: 0,
    action: "revise",
    reason: "Human draft",
    terms: { ...terms, private_notes: "secret" },
    actorId: "spoof",
  };
  const parsed = validateCommand(c);
  assert.equal(parsed.actorId, undefined);
  assert.equal(parsed.terms.private_notes, undefined);
  for (const bad of [
    { ...c, expectedVersion: -1 },
    { ...c, action: "hire" },
    { ...c, reason: "" },
    { ...c, requestId: "x" },
    { ...c, termsVersion: 1.1 },
  ])
    assert.throws(() => validateCommand(bad));
  for (const bad of [
    { ...terms, salary_cents: NaN },
    { ...terms, salary_cents: 0.5 },
    { ...terms, currency: "mxn" },
    { ...terms, expires_at: "tomorrow" },
    { ...terms, legal_version: "" },
  ])
    assert.throws(() => validateTerms(bad));
});
test("05 adapter excludes private source fields and requires reviewed version", () => {
  const data = {
    applicationId: id,
    evaluationVersion: 2,
    rubricVersion: "1",
    status: "human_validated",
    exportId: id,
    notice: "Reviewable",
    private_notes: "secret",
    documents: ["private"],
  };
  const card = assessmentCard(
    { organizationId: id, applicationId: id },
    id,
    data,
    "reviewer",
  );
  assert.equal(JSON.stringify(card).includes("secret"), false);
  assert.equal(card.sourceVersion, "2");
  assert.equal(card.documents, undefined);
  assert.throws(() =>
    assessmentCard(
      { organizationId: id, applicationId: "other" },
      id,
      data,
      "reviewer",
    ),
  );
  assert.throws(() =>
    assessmentCard(
      { organizationId: id, applicationId: id },
      id,
      { ...data, status: "preliminary" },
      "reviewer",
    ),
  );
});
test("06 reference adapter binds tenant, application, author and human review without copying transcript", () => {
  const scope = { organizationId: id, applicationId: id };
  const artifact = {
    schema: "talent.simulation.evidence.v1",
    ...scope,
    simulation: { id, version: 1, transcript: "private" },
    review: { reviewerId: "reviewer", rationale: "Human review" },
    synthetic: true,
    rubric: { version: 1 },
    fingerprints: { source: "digest" },
  };
  const row = {
    id,
    organization_id: id,
    application_id: id,
    author_id: "reviewer",
    notes: JSON.stringify(artifact),
  };
  const card = simulationCard(scope, row);
  assert.equal(card.synthetic, true);
  assert.equal(JSON.stringify(card).includes("private"), false);
  assert.ok(card.limits.length);
  for (const bad of [
    { ...row, organization_id: "other" },
    { ...row, application_id: "other" },
    { ...row, author_id: "other" },
    { ...row, notes: JSON.stringify({ ...artifact, synthetic: false }) },
  ])
    assert.throws(() => simulationCard(scope, bad));
});
test("ES EN PT FR cover exactly the same interface keys", () => {
  for (const locale of ["es", "en", "pt", "fr"])
    assert.deepEqual(
      Object.keys(messages[locale]).sort(),
      Object.keys(messages.es).sort(),
    );
});
