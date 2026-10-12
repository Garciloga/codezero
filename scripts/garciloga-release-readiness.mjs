#!/usr/bin/env node
/**
 * Usage: node scripts/garciloga-release-readiness.mjs [--target=pilot|paid|enterprise|full] [--json]
 * This audit is intentionally read-only and never deploys anything.
 */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { resolve, dirname } from "node:path";
import { auditCommercialReadiness, RELEASE_COHORTS } from "../lib/garciloga-release-readiness.mjs";

const args = process.argv.slice(2);
const targetArg = args.find(arg => arg.startsWith("--target="));
const target = targetArg?.slice("--target=".length);
if (target && !(target in RELEASE_COHORTS)) {
  console.error("Invalid cohort. Valid: pilot, paid, enterprise, full");
  process.exit(2);
}
if (args.some(arg => arg !== "--json" && !arg.startsWith("--target="))) {
  console.error("Unknown argument");
  process.exit(2);
}
const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const path = resolve(root, "docs/operations/drafts/garciloga-commercial-release-gates-20261012.json");
const snapshot = auditCommercialReadiness(JSON.parse(readFileSync(path, "utf8")));
if (args.includes("--json")) {
  console.log(JSON.stringify(snapshot, null, 2));
} else {
  console.log("Garciloga B0 · draft evidence audit (NO DEPLOY)");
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
