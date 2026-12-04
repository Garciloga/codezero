import assert from "node:assert/strict";
import { test } from "node:test";
import { customerField, harkatSupportCounts, isCommitmentDate } from "../lib/service360/customers.ts";

test("accepts only consistent non-negative Harkat counts and strips unrelated fields", () => {
  assert.deepEqual(harkatSupportCounts({ total: 4, open: 1, resolved: 3, subject: "internal" }),
    { total: 4, open: 1, resolved: 3 });
  assert.deepEqual(harkatSupportCounts({ total: 0, open: 0, resolved: 0 }), { total: 0, open: 0, resolved: 0 });
  for (const input of [null, { total: 1, open: 1, resolved: 1 }, { total: -1, open: 0, resolved: -1 },
    { total: 1.1, open: 1.1, resolved: 0 }, { total: "1", open: 1, resolved: 0 }]) {
    assert.equal(harkatSupportCounts(input), null);
  }
});

test("customer field validation preserves blank optional values and rejects invalid input", () => {
  const form = new FormData();
  form.set("company", "  Company  ");
  form.set("phone", "  ");
  form.set("email", "\0customer@example.test");
  assert.equal(customerField(form, "company", 160), "Company");
  assert.equal(customerField(form, "phone", 16), "");
  assert.equal(customerField(form, "company", 3), null);
  assert.equal(customerField(form, "email", 254), null);
  assert.equal(customerField(form, "missing", 10), null);
});

test("commitment date validation rejects invalid or noncanonical calendar dates", () => {
  assert.equal(isCommitmentDate("2028-02-29"), true);
  assert.equal(isCommitmentDate("2000-01-01"), true);
  for (const value of ["2027-02-29", "2026-04-31", "2026-13-01", "1999-12-31", "2026-1-09", "2026-12-03T00:00Z", null]) {
    assert.equal(isCommitmentDate(value), false);
  }
});
