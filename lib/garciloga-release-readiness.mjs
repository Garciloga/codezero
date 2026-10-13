/**
 * Pure, read-only commercial acceptance audit.
 * Passing a subset of gates NEVER authorizes a merge, deploy or real billing.
 * A human must validate attached evidence against the stated environment/SHA.
 */
export const RELEASE_COHORTS = Object.freeze({
  pilot: ["ACC-01", "ACC-02", "ACC-03", "ACC-04", "ACC-05", "ACA-01", "ACA-02", "SUP-01"],
  paid: ["ACC-01", "ACC-02", "ACC-03", "ACC-04", "ACC-05", "ACA-01", "ACA-02", "SUP-01", "BILL-01", "BILL-02", "BILL-03", "BILL-04"],
  enterprise: ["ACC-01", "ACC-02", "ACC-03", "ACC-04", "ACC-05", "ACA-01", "ACA-02", "SUP-01", "BILL-01", "BILL-02", "BILL-03", "BILL-04", "TEAM-01", "STAFF-01"],
  full: ["ACC-01", "ACC-02", "ACC-03", "ACC-04", "ACC-05", "ACA-01", "ACA-02", "SUP-01", "BILL-01", "BILL-02", "BILL-03", "BILL-04", "TEAM-01", "STAFF-01", "OPS-01", "MOB-01", "L10N-01"],
});

const approvedStatuses = new Set(["PENDING", "IN_TEST", "APPROVED_E2E"]);
const hasText = value => typeof value === "string" && value.trim().length > 0;
const isEvidenceLink = value => {
  const link = typeof value === "string" ? value : value && typeof value === "object" ? (value.url ?? value.link) : "";
  if (!hasText(link) || link !== link.trim() || /\\s/.test(link)) return false;
  // Offline syntax validation only: the link must still be reviewed by a human.
  if (link.startsWith("artifact:")) return /^artifact:[A-Za-z0-9][A-Za-z0-9._/-]{0,199}$/.test(link) &&
    !link.includes("..");
  try {
    const url = new URL(link);
    return url.protocol === "https:" && Boolean(url.hostname) &&
      !url.username && !url.password && !url.hostname.endsWith(".localhost") &&
      url.hostname !== "localhost";
  } catch {
    return false;
  }
};
/**
 * The requested acceptance SHA must identify the exact clean local checkout.
 * This is a guardrail against auditing evidence for a different or dirty candidate.
 * It does not attest remote CI, proof authenticity or the human release approval.
 */
export function isExactCleanCheckout({ expectedCommitSha, actualCommitSha, porcelainStatus }) {
  const fullSha = value => typeof value === "string" && /^[0-9a-f]{40}$/i.test(value);
  return fullSha(expectedCommitSha) && fullSha(actualCommitSha) &&
    expectedCommitSha.toLowerCase() === actualCommitSha.toLowerCase() &&
    typeof porcelainStatus === "string" && porcelainStatus.trim() === "";
}

export function hasQualifiedEvidence(gate, { expectedCommitSha } = {}) {
  if (!gate || gate.status !== "APPROVED_E2E") return false;
  // For a release candidate, an E2E approval for a DIFFERENT commit is stale.
  // No prefix comparison: require the complete 40-character Git commit SHA.
  if (expectedCommitSha !== undefined &&
    (!/^[0-9a-f]{40}$/i.test(expectedCommitSha) ||
      String(gate.commit_sha ?? "").toLowerCase() !== expectedCommitSha.toLowerCase())) return false;
  return hasText(gate.environment) && !/production|live/i.test(gate.environment) &&
    hasText(gate.commit_sha) && /^[0-9a-f]{40}$/i.test(gate.commit_sha) &&
    hasText(gate.reviewed_by) && hasText(gate.observed_result) &&
    Array.isArray(gate.evidence) && gate.evidence.length > 0 &&
    gate.evidence.every(isEvidenceLink);
}

/**
 * Reports acceptance evidence, not deployed product readiness.
 * A syntactically valid link does not prove that evidence was reviewed.
 * Pass expectedCommitSha to reject all approvals from a different candidate.
 */
export function auditCommercialReadiness(manifest, { expectedCommitSha } = {}) {
  const expected = RELEASE_COHORTS.full;
  const gates = Array.isArray(manifest?.gates) ? manifest.gates : [];
  const byId = new Map();
  const errors = [];
  if (expectedCommitSha !== undefined && !/^[0-9a-f]{40}$/i.test(expectedCommitSha)) {
    errors.push("Expected release SHA must contain exactly 40 hexadecimal characters");
  }
  if (gates.length !== expected.length || manifest?.acceptance_total !== expected.length) {
    errors.push("Acceptance matrix must contain exactly 17 gates");
  }
  for (const gate of gates) {
    if (!gate || !hasText(gate.id)) { errors.push("Gate without ID"); continue; }
    if (byId.has(gate.id)) errors.push("Duplicated gate ID: " + gate.id);
    byId.set(gate.id, gate);
    if (!expected.includes(gate.id)) errors.push("Unexpected gate ID: " + gate.id);
    if (!approvedStatuses.has(gate.status)) errors.push("Invalid status: " + gate.id);
    if (gate.status === "APPROVED_E2E" && !hasQualifiedEvidence(gate, { expectedCommitSha })) {
      errors.push("Approval lacks valid evidence: " + gate.id);
    }
  }
  for (const id of expected) if (!byId.has(id)) errors.push("Missing gate: " + id);
  const qualified = gate => hasQualifiedEvidence(gate, { expectedCommitSha });
  const approved = [...byId.values()].filter(qualified).length;
  const declared = gates.filter(gate => gate?.status === "APPROVED_E2E").length;
  if (manifest?.certified_end_to_end_count !== declared || declared !== approved) {
    errors.push("Certified E2E count does not match independently qualified evidence");
  }
  const cohorts = Object.fromEntries(Object.entries(RELEASE_COHORTS).map(([name, ids]) => {
    const accepted = ids.filter(id => qualified(byId.get(id)));
    return [name, {
      approved: accepted.length,
      total: ids.length,
      percentage: Math.round(accepted.length / ids.length * 100),
      missing: ids.filter(id => !qualified(byId.get(id))),
      evidence_complete: accepted.length === ids.length && errors.length === 0
    }];
  }));
  const authorizedForRelease = false; // Explicit owner sign-off and production safety are external gates.
  return {
    valid_manifest: errors.length === 0,
    expected_commit_sha: expectedCommitSha ?? null,
    errors,
    approved_end_to_end: approved,
    total: expected.length,
    percent_end_to_end: Math.round(approved / expected.length * 100),
    cohorts,
    authorized_for_release: authorizedForRelease,
    owner_approval_recorded: manifest?.approved_for_production === true,
    reminder: "Acceptance metadata requires human verification. No merge, deploy, emails, certificates or real charges are authorized by this audit."
  };
}
