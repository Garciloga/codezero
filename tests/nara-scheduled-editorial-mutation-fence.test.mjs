import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";

const migration=readFileSync(
  new URL("../supabase/migrations/20261109100000_nara_scheduled_editorial_mutation_fence.sql",import.meta.url),
  "utf8"
);
const previous=readFileSync(
  new URL("../supabase/migrations/20261105161000_nara_editorial_external_collision_fence.sql",import.meta.url),
  "utf8"
);

test("phase 36: DB guard covers INSERT and every UPDATE, not only status changes",()=>{
  assert.match(previous,/before update of status on nara\.publication_jobs/i);
  assert.match(migration,/before insert or update on nara\.publication_jobs/i);
  assert.match(migration,/for each row/i);
  assert.match(migration,/nara\.guard_scheduled_editorial_mutation\(\)/);
  assert.match(migration,/create or replace function nara\.guard_scheduled_editorial_mutation\(\)/);
});

test("phase 36: directly inserting scheduled editorial jobs is rejected, unlike drafts",()=>{
  assert.match(migration,/if tg_op = 'INSERT' then/);
  assert.match(migration,/new\.status = 'scheduled' and new\.editorial_idea_id is not null/);
  assert.match(migration,/nara_editorial_direct_schedule_forbidden/);
  assert.match(migration,/return new;/);
});

test("phase 36: same-status scheduling cannot silently move, replace or detach the job",()=>{
  assert.match(migration,/old\.status = 'scheduled'/);
  assert.match(migration,/new\.status = 'scheduled'/);
  assert.match(migration,/old\.editorial_idea_id is not null\s+or new\.editorial_idea_id is not null/);
  for(const column of [
    "workspace_id","editorial_idea_id","provider","channel",
    "account_id","account_identity","payload","content_hash","due_at",
    "authorization_source","autonomy_policy_revision","revision",
    "approved_by","approved_revision","approved_at"
  ]){
    assert.match(migration,new RegExp("new\\."+column+"\\b"));
    assert.match(migration,new RegExp("old\\."+column+"\\b"));
  }
  assert.match(migration,/is distinct from row\(/);
  assert.match(migration,/nara_scheduled_editorial_immutable/);
});

test("phase 36: restrictive rights and old external collision preflight remain intact",()=>{
  assert.match(migration,/security invoker set search_path = ''/);
  assert.match(migration,/revoke all on function nara\.guard_scheduled_editorial_mutation\(\)/);
  assert.match(migration,/from public, anon, authenticated/);
  assert.match(migration,/to service_role/);
  assert.doesNotMatch(migration,/update nara\.marketing_execution_authority|insert into nara\.buffer_outbound_attempts|scheduleBufferOnce/i);
  assert.match(previous,/nara_external_post_collision/);
  assert.match(previous,/nara_publisher_handover_required/);
  assert.match(previous,/nara_external_inventory_changed_after_handover/);
});
