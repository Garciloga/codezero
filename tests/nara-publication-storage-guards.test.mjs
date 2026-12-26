import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const ddl = readFileSync(new URL("../supabase/migrations/20261105090000_nara_publication_queue.sql", import.meta.url), "utf8");
test("publishing storage defaults closed to client roles", () => {
  assert.match(ddl, /revoke all on schema nara from public, anon, authenticated/i);
  for (const table of ["publication_jobs", "publication_receipts", "publication_audit_events"]) {
    assert.match(ddl, new RegExp("alter table nara\\." + table + " enable row level security", "i"));
  }
  assert.doesNotMatch(ddl, /create policy\s+/i);
});
test("dedupe and receipts are durable, audit/receipt records immutable", () => {
  assert.match(ddl, /create unique index if not exists nara_publication_jobs_active_dedupe/i);
  assert.match(ddl, /unique \(provider, provider_post_id\)/i);
  assert.match(ddl, /create trigger nara_receipt_immutable/i);
  assert.match(ddl, /create trigger nara_audit_immutable/i);
  assert.match(ddl, /approved_states_require_approval/i);
});
