import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";

const root = new URL("../qa/time-off/", import.meta.url);
const read = (file) => readFileSync(new URL(file, root), "utf8");
const manifest = JSON.parse(read("manifest.json"));

test("QA Time Off source is a NON-PRODUCTION snapshot dependent on #584", () => {
  assert.equal(manifest.production_deploy, false);
  assert.equal(manifest.migrations_ready, false);
  assert.equal(manifest.core_dependency_pr, 584);
  assert.equal(manifest.sql_function_count, 35);
  assert.equal(manifest.validations.authenticated_multi_tenant_e2e, "NOT_RUN");
  assert.equal(manifest.validations.payroll, "NOT_OFFERED");
  assert.equal(manifest.validations.clamav_activated, "NO");
});

test("Deno Edge snapshots are EXCLUDED from the Next.js TypeScript glob", () => {
  const tsconfig = JSON.parse(readFileSync(new URL("../tsconfig.json", import.meta.url), "utf8"));
  assert.ok(tsconfig.include.includes("**/*.ts"), "Review TS include rules before changing QA source paths");
  assert.equal(manifest.edge_functions.length, 5);
  assert.equal(manifest.edge_functions.filter((f) => f.verify_jwt).length, 1);
  for (const { slug } of manifest.edge_functions) {
    const snapshot = "edge-functions/" + slug + "/index.ts.snapshot";
    assert.ok(read(snapshot).length > 1000, "Missing QA snapshot " + snapshot);
    assert.equal(existsSync(new URL("edge-functions/" + slug + "/index.ts", root)), false,
      "Deno index.ts must not be compiled by Next.js: " + slug);
  }
});

test("QA API preserves leave safeguards without offering payroll", () => {
  const src = read("edge-functions/garciloga-qa-module-api/index.ts.snapshot");
  for (const action of [
    "qa_leave_cancel_safe", "qa_leave_replace_partial", "qa_leave_retroactive_sign",
    "qa_leave_full_day_capture", "qa_leave_employee_calendar_preview",
  ]) assert.ok(src.includes(action), "Missing RPC " + action);
  assert.ok(!src.includes("timeoff/payroll/handoff"), "No payroll transfer endpoint allowed");
});

test("documents are server-only, and no embedded credentials appear in snapshots", () => {
  const src = read("edge-functions/garciloga-qa-leave-evidence/index.ts.snapshot");
  assert.ok(src.includes("SUPABASE_SERVICE_ROLE_KEY"));
  assert.ok(src.includes("/auth/v1/user"));
  assert.ok(src.includes("qa_leave_evidence_register"));
  for (const { slug } of manifest.edge_functions) {
    const content = read("edge-functions/" + slug + "/index.ts.snapshot");
    assert.doesNotMatch(content, /eyJhbGciOi|sb_secret_|sk_[a-z0-9]{24,}/i);
  }
});

test("all 35 SQL functions are auditable snapshots, NOT auto-migrations", () => {
  const sql = [1, 2, 3].map((part) => read("sql/functions-0" + part + ".snapshot.sql")).join("\n");
  assert.match(sql, /SNAPSHOT ONLY - NOT A PRODUCTION MIGRATION/);
  assert.equal((sql.match(/^-- qa_leave_/gm) ?? []).length, 35);
  for (const name of [
    "qa_leave_employee_calendar_preview", "qa_leave_replace_partial",
    "qa_leave_retroactive_sign", "qa_leave_document_scan_state",
  ]) assert.ok(sql.includes(name), "Missing SQL function " + name);
});

test("reconciliation reports production blockers rather than claiming certification", () => {
  const doc = read("CORE_RECONCILIATION_584.md");
  assert.ok(doc.includes("#584"));
  assert.ok(doc.includes("#600"));
  assert.ok(doc.includes("20261109092800"));
  assert.ok(doc.includes("NO fusionar"));
});

test("HR reconciliation draft splits decision audit from payroll", () => {
  const draft = read("migration-candidates/0001_nonpayroll_hr_review.sql");
  assert.match(draft, /CANDIDATE ONLY - NOT AN APPLIED OR PRODUCTION MIGRATION/);
  assert.match(draft, /create table public\.leave_reconciliation_hr_decisions/i);
  assert.match(draft, /create function public\.leave_review_reconciliation/i);
  assert.match(draft, /'noPayroll',true/i);
  assert.doesNotMatch(draft, /leave_payroll_handoff_drafts|tt_payroll_periods|handoffDraftId/i);
  assert.doesNotMatch(draft, /security definer/i);
});
