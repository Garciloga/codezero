import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const sql = readFileSync(new URL("../supabase/migrations/20261105093000_nara_atomic_dispatch_claim.sql",import.meta.url),"utf8");
test("claim is for approved due jobs and locks rows atomically",()=>{
 assert.match(sql,/approved_revision = j\.revision/);
 assert.match(sql,/approved_by is not null/);
 assert.match(sql,/for update skip locked limit 1/i);
 assert.match(sql,/j\.status = 'scheduled'/);
 assert.match(sql,/j\.proof_id is null/);
 assert.match(sql,/j\.attempts < 3/);
});
test("no client may execute dispatch claim and every reservation emits audit",()=>{
 assert.match(sql,/revoke all on function nara\.claim_approved_publication\(timestamptz, integer\)[\s\S]*from public, anon, authenticated/i);
 assert.match(sql,/insert into nara\.publication_audit_events/i);
 assert.doesNotMatch(sql,/http_post|fetch\(|publishPostNow|metricool\.com|buffer\.com/i);
});
