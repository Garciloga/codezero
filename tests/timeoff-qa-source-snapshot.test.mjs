import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const root = new URL("../qa/time-off/", import.meta.url);
const read = (file) => readFileSync(new URL(file, root), "utf8");
const manifest = JSON.parse(read("manifest.json"));

test("QA Time Off snapshot does not claim production readiness", () => {
  assert.equal(manifest.production_deploy, false);
  assert.equal(manifest.migrations_ready, false);
  assert.equal(manifest.core_dependency_pr, 584);
  assert.equal(manifest.validations.authenticated_multi_tenant_e2e, "NOT_RUN");
  assert.equal(manifest.validations.payroll, "NOT_OFFERED");
});

test("API snapshot contains cancellation, replacement, dual review and full-day evidence", () => {
  const src = read("edge-functions/garciloga-qa-module-api/index.ts");
  for (const action of ["qa_leave_cancel_safe", "qa_leave_replace_partial", "qa_leave_retroactive_sign", "qa_leave_full_day_capture", "qa_leave_employee_calendar_preview"]) {
    assert.ok(src.includes(action), "Missing RPC " + action);
  }
});

test("document handler keeps secret at server and verifies users", () => {
  const src = read("edge-functions/garciloga-qa-leave-evidence/index.ts");
  assert.ok(src.includes("SUPABASE_SERVICE_ROLE_KEY"));
  assert.ok(src.includes("/auth/v1/user"));
  assert.ok(src.includes("qa_leave_evidence_register"));
  assert.doesNotMatch(src, /eyJhbGciOi|sb_secret_|sk_[a-z0-9]{24,}/i);
});

test("35 SQL source definitions are exported outside migrations", () => {
  const sql = [1, 2, 3].map((part) => read("sql/functions-0" + part + ".snapshot.sql")).join("\n");
  assert.match(sql, /SNAPSHOT ONLY - NOT A PRODUCTION MIGRATION/);
  for (const name of ["qa_leave_employee_calendar_preview","qa_leave_replace_partial","qa_leave_retroactive_sign","qa_leave_document_scan_state"]) {
    assert.ok(sql.includes(name), "Missing SQL source " + name);
  }
  assert.equal(manifest.sql_function_count, 35);
});

test("five Edge sources and JWT metadata are present", () => {
  assert.equal(manifest.edge_functions.length, 5);
  assert.equal(manifest.edge_functions.filter((f) => f.verify_jwt).length, 1);
  for (const f of manifest.edge_functions) {
    const src = read("edge-functions/" + f.slug + "/index.ts");
    assert.ok(src.length > 1000, "Missing QA source for " + f.slug);
  }
});
