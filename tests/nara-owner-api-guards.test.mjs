import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const route = readFileSync(new URL("../app/api/admin/nara-publications/route.ts", import.meta.url), "utf8");
const sql = readFileSync(new URL("../supabase/migrations/20261105100000_nara_owner_queue_rpc.sql", import.meta.url), "utf8");
const guarded = readFileSync(new URL("../supabase/migrations/20261105114500_nara_exact_owner_approval.sql", import.meta.url), "utf8");
test("owner route is opt-in, authenticated, same-origin, rate-limited and has no publish adapter",()=>{
 assert.match(route,/GARCILOGA_NARA_QUEUE_ENABLED === "1"/);
 assert.match(route,/server\.auth\.getUser\(\)/);
 assert.match(route,/requireOwner\(user\.id\)/);
 assert.match(route,/trustedWorkspaceMutation\(request\)/);
 assert.match(route,/consumeRateLimit\(/);
 assert.match(route,/boundedJson\(/);
 assert.doesNotMatch(route,/publishPostNow|createPost\(|fetch\(\s*['"]https:\/\//);
});
test("owner functions require active profile role and optimistic concurrency",()=>{
 assert.match(sql,/p\.role = 'owner' and p\.status = 'active'/);
 assert.match(sql,/for update/i);
 assert.match(sql,/p_expected_revision/);
 assert.match(sql,/p_expected_status/);
 assert.match(sql,/insert into nara\.publication_audit_events/i);
 assert.match(sql,/security invoker/i);
});
test("only service role can invoke list and current guarded RPC",()=>{
 assert.match(sql,/revoke all on function public\.nara_queue_owner_list[\s\S]*from public, anon, authenticated/);
 assert.match(sql,/revoke all on function public\.nara_queue_owner_transition[\s\S]*from public, anon, authenticated/);
 assert.match(sql,/grant execute on function public\.nara_queue_owner_transition[\s\S]*to service_role/);
});
