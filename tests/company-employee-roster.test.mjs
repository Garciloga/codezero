import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {
  EMPLOYEE_PAGE_SIZE, employeeFilters, escapeEmployeeLike,
  employeeSearchParams, employeeCsv,
} from "../lib/company-employee-roster.ts";

test("employee filters reject unknown roles and statuses and bound pagination", () => {
  assert.deepEqual(employeeFilters({ role: "owner", status: "inactive", page: "2", q: " Luisa " }),
    { q: "Luisa", role: "owner", status: "inactive", page: 2 });
  assert.deepEqual(employeeFilters({ role: "superuser", status: "deleted", page: "-1", q: "A".repeat(100) }),
    { q: "A".repeat(80), role: "all", status: "all", page: 1 });
  assert.equal(employeeFilters({ page: "99999" }).page, 10000);
  assert.equal(employeeFilters({ page: "12foo" }).page, 1);
  assert.equal(EMPLOYEE_PAGE_SIZE, 25);
});
test("search wildcards stay literal and filters survive pagination", () => {
  assert.equal(escapeEmployeeLike("a_%"), "a\\_\\%");
  const params = employeeSearchParams(employeeFilters({ q: "Ana", status: "active", page: "4" }), 2);
  assert.equal(params.get("q"), "Ana");
  assert.equal(params.get("status"), "active");
  assert.equal(params.get("page"), "2");
});
test("CSV quotes correctly, neutralizes formulas and preserves inactive members", () => {
  const csv = employeeCsv([
    { user_id: "u1", display_name: "=SUM(1+1)", role: "learner", job_title: 'Ventas, "sur"', reports_to: null, active: true },
    { user_id: "u2", display_name: "  @cmd", role: "admin", job_title: "\t+2", reports_to: "u1", active: false },
  ]);
  assert.ok(csv.startsWith("\uFEFF"));
  assert.ok(csv.includes("\"'=SUM(1+1)\""));
  assert.ok(csv.includes("\"'  @cmd\""));
  assert.ok(csv.includes("\"'\t+2\""));
  assert.ok(csv.includes('\"Ventas, \"\"sur\"\"\"'));
  assert.ok(csv.endsWith('\"Inactivo\"\r\n'));
  assert.equal(csv.trim().split("\r\n").length, 3);
});
test("company roster and export require tenant membership and tenant-scoped reads", () => {
  const page = fs.readFileSync("app/teams/[organizationId]/employees/page.tsx", "utf8");
  const exported = fs.readFileSync("app/api/teams/[organizationId]/employees/export/route.ts", "utf8");
  for (const source of [page, exported]) {
    assert.match(source, /companyContext\(org\)/);
    assert.match(source, /!session\?\.manager/);
    assert.match(source, /\.eq\("organization_id", org\)/);
  }
  assert.match(exported, /Cache-Control": "private, no-store"/);
  assert.match(exported, /count > EMPLOYEE_CSV_LIMIT/);
});
