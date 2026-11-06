import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const route=readFileSync(new URL("../app/api/admin/nara-publications/route.ts",import.meta.url),"utf8");
const ui=readFileSync(new URL("../app/components/nara-publication-editor.tsx",import.meta.url),"utf8");
const schema=readFileSync(new URL("../supabase/migrations/20261105103000_nara_owner_draft_authoring.sql",import.meta.url),"utf8");
const approval=readFileSync(new URL("../supabase/migrations/20261105114500_nara_exact_owner_approval.sql",import.meta.url),"utf8");

test("draft endpoint is owner authenticated, rate-limited and opt-in",()=>{
 assert.match(route,/GARCILOGA_NARA_QUEUE_ENABLED === "1"/);
 assert.match(route,/server\.auth\.getUser\(\)/);
 assert.match(route,/requireOwner\(user\.id\)/);
 assert.match(route,/trustedWorkspaceMutation\(request\)/);
 assert.match(route,/consumeRateLimit\(/);
 assert.match(route,/buildDraft\(body, targets\(\)\)/);
 assert.match(route,/p_content_hash: draft\.contentHash/);
 assert.doesNotMatch(route,/publishPostNow|createPost\(|fetch\(\s*['"]https:\/\//);
});
test("editor sends version preconditions and never publishes",()=>{
 assert.match(ui,/action: initial \? "draft_update" : "draft_create"/);
 assert.match(ui,/expectedRevision:initial\.revision/);
 assert.match(ui,/expectedStatus:initial\.status/);
 assert.match(ui,/media:\[\]/);
 assert.match(ui,/toLocaleString\("es-MX"/);
 assert.doesNotMatch(ui,/publishPostNow|sendToMetricool|postNow/);
});
test("save draft is atomic, owner-only, and edits invalidate approval",()=>{
 assert.match(schema,/p\.role = 'owner' and p\.status = 'active'/);
 assert.match(schema,/p_workspace_id is distinct from 'garciloga-marketing'/);
 assert.match(schema,/where j\.id = p_job and j\.workspace_id = p_workspace_id for update/);
 assert.match(schema,/v_job\.revision is distinct from p_expected_revision/);
 assert.match(schema,/revision = j\.revision \+ 1/);
 assert.match(schema,/approved_revision = null, approved_by = null, approved_at = null/);
 assert.match(schema,/insert into nara\.publication_audit_events/);
 assert.match(schema,/revoke all on function public\.nara_queue_owner_save_draft/);
});
test("owner cannot approve unseen media or missing preview",()=>{
 assert.match(approval,/jsonb_typeof\(v_job\.payload->'text'\) is distinct from 'string'/);
 assert.match(approval,/v_job\.payload->'media' is distinct from '\[\]'::jsonb/);
});
