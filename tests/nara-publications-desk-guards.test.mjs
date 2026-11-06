import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const ui = readFileSync(new URL("../app/components/nara-publications-desk.tsx", import.meta.url),"utf8");
const page = readFileSync(new URL("../app/admin/nara-publications/page.tsx", import.meta.url),"utf8");
const rpc = readFileSync(new URL("../supabase/migrations/20261105100000_nara_owner_queue_rpc.sql", import.meta.url),"utf8");
test("dashboard and page are feature-flagged and restricted to owner",()=>{
 assert.match(page,/GARCILOGA_NARA_QUEUE_ENABLED/);
 assert.match(page,/server\.auth\.getUser\(\)/);
 assert.match(page,/requireOwner\(user\.id\)/);
 assert.match(ui,/api\/admin\/nara-publications/);
});
test("human reviews exact destination, content and revision",()=>{
 assert.match(ui,/job\.preview_text/);
 assert.match(ui,/job\.content_hash/);
 assert.match(ui,/window\.confirm\(/);
 assert.match(ui,/expectedRevision:job\.revision/);
 assert.match(ui,/expectedStatus:job\.status/);
 assert.match(ui,/Sin vista previa: no se debe aprobar/);
});
test("owner RPC delivers preview-only fields rather than raw payload",()=>{
 assert.match(rpc,/j\.payload->>'text'/);
 assert.match(rpc,/j\.content_hash/);
 assert.doesNotMatch(rpc,/select\s+j\.payload\s*[\s,]/i);
});
test("UI never invokes an external publishing service",()=>{
 assert.doesNotMatch(ui,/publishPostNow|metricool\.com|buffer\.com|\/api\/publish-now/);
});
