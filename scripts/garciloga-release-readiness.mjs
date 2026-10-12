#!/usr/bin/env node
/**
 * Usage: node scripts/garciloga-release-readiness.mjs [--target=pilot|paid|enterprise|full --sha=<40-hex-commit>] [--json]
 * This audit is intentionally read-only and never deploys anything.
 */
import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { resolve, dirname } from "node:path";
import { auditCommercialReadiness, RELEASE_COHORTS, isExactCleanCheckout } from "../lib/garciloga-release-readiness.mjs";

const args = process.argv.slice(2);
const targetArg = args.find(arg => arg.startsWith("--target="));
const target = targetArg?.slice("--target=".length);
const shaArg = args.find(arg => arg.startsWith("--sha="));
const expectedCommitSha = shaArg?.slice("--sha=".length);
if (args.filter(arg => arg.startsWith("--target=")).length > 1 ||
    args.filter(arg => arg.startsWith("--sha=")).length > 1) {
  console.error("Duplicate --target or --sha arguments");
  process.exit(2);
}
if (target && !expectedCommitSha) {
  console.error("A requested release cohort must be audited against --sha=<full commit SHA>");
  process.exit(2);
}
if (expectedCommitSha !== undefined && !/^[0-9a-f]{40}$/i.test(expectedCommitSha)) {
  console.error("Invalid --sha: expected a full 40-character hexadecimal commit SHA");
  process.exit(2);
}
if (target && !(target in RELEASE_COHORTS)) {
  console.error("Invalid cohort. Valid: pilot, paid, enterprise, full");
  process.exit(2);
}
if (args.some(arg => arg !== "--json" && !arg.startsWith("--target=") && !arg.startsWith("--sha="))) {
  console.error("Unknown argument");
  process.exit(2);
}
const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
// A passed --sha is not sufficient: fail closed unless we are inspecting that
// exact commit with no tracked or untracked modifications in the checkout.
if (target) {
  let actualCommitSha;
  let porcelainStatus;
  try {
    actualCommitSha = execFileSync("git", ["rev-parse", "--verify", "HEAD"], {
      cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"]
    }).trim();
    porcelainStatus = execFileSync("git", ["status", "--porcelain", "--untracked-files=normal"], {
      cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"]
    });
  } catch {
    console.error("Cannot establish the checked-out Git commit and clean worktree");
    process.exit(2);
  }
  if (!isExactCleanCheckout({ expectedCommitSha, actualCommitSha, porcelainStatus })) {
    console.error("Release candidate mismatch or dirty checkout: require clean HEAD matching --sha");
    process.exit(2);
  }
}
const path = resolve(root, "docs/operations/drafts/garciloga-commercial-release-gates-20261012.json");
const snapshot = auditCommercialReadiness(JSON.parse(readFileSync(path, "utf8")), { expectedCommitSha });
if (args.includes("--json")) {
  console.log(JSON.stringify(snapshot, null, 2));
} else {
  console.log("Garciloga B0 · draft evidence audit (NO DEPLOY)");
  if (expectedCommitSha) console.log("Audited candidate SHA: " + expectedCommitSha);
  else console.log("Informational mode: no candidate SHA bound (never a release approval)");
  console.log("Manifest: " + (snapshot.valid_manifest ? "valid" : "INVALID") +
    "; verified evidence: " + snapshot.approved_end_to_end + "/" + snapshot.total +
    " (" + snapshot.percent_end_to_end + "%)");
  for (const [name, cohort] of Object.entries(snapshot.cohorts)) {
    console.log(name + ": " + cohort.approved + "/" + cohort.total +
      (cohort.evidence_complete ? " evidence complete" : " pending " + cohort.missing.join(", ")));
  }
  if (snapshot.errors.length) console.error(snapshot.errors.join("\n"));
  console.log(snapshot.reminder);
}
if (!snapshot.valid_manifest || (target && !snapshot.cohorts[target].evidence_complete)) process.exitCode = 1;
