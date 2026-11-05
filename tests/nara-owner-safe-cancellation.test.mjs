import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {cancelBeforeDispatch, approve, requestApproval, schedule} from "../lib/nara/publishing-queue.ts";

const migration=readFileSync(new URL("../supabase/migrations/20261105120000_nara_owner_safe_cancel.sql",import.meta.url),"utf8");
const route=readFileSync(new URL("../app/api/admin/nara-publications/route.ts",import.meta.url),"utf8");
const desk=readFileSync(new URL("../app/components/nara-publications-desk.tsx",import.meta.url),"utf8");
const base={
  id:"job-1",workspaceId:"garciloga-marketing",channel:"linkedin",accountId:"buffer-page",
  accountIdentity:"linkedin:garciloga",provider:"buffer",
  contentHash:"a".repeat(64),revision:1,status:"draft",
  dueAt:"2026-11-10T16:00:00Z",attempts:0
};

test("owner can cancel an untouched internal draft or scheduled job",()=>{
  assert.equal(cancelBeforeDispatch(base).status,"cancelled");
  const approved=approve(requestApproval(base),"owner","2026-11-05T12:00:00Z");
  const scheduled=schedule(approved);
  const cancelled=cancelBeforeDispatch(scheduled);
  assert.equal(cancelled.status,"cancelled");
  assert.equal(cancelled.approvedBy,undefined);
  assert.equal(cancelled.approvedRevision,undefined);
});

test("cancel fails closed on dispatch or publication evidence",()=>{
  for(const override of [
    {status:"dispatching",attempts:1},
    {status:"reconcile",attempts:1},
    {status:"retry_wait",attempts:1},
    {status:"published",attempts:1},
    {status:"cancelled"},
    {status:"scheduled",attempts:1},
    {status:"scheduled",dispatchKey:"claim-1"},
    {status:"scheduled",leaseUntil:"2026-11-10T16:05:00Z"},
    {status:"scheduled",nextAttemptAt:"2026-11-10T17:00:00Z"},
    {status:"scheduled",proof:{provider:"buffer",providerPostId:"remote",providerConfirmedAt:"2026-11-10T16:00:00Z",retrievedAt:"2026-11-10T16:01:00Z"}}
  ]) assert.throws(()=>cancelBeforeDispatch({...base,...override}),/dispatch_or_publication_may_exist/);
});

test("SQL row locks and compares exact reviewed fields before cancelling",()=>{
  assert.match(migration,/security invoker/);
  assert.match(migration,/j\.workspace_id = 'garciloga-marketing'[\s\S]*for update/i);
  for(const field of ["revision","status","content_hash","due_at","provider","channel","account_id"])
    assert.ok(migration.includes("v_job."+field+" is distinct from p_expected_"),field);
  for(const line of ["v_job.attempts <> 0","v_job.proof_id is not null","v_job.claim_token is not null","v_job.dispatch_key is not null","v_job.lease_until is not null"])
    assert.ok(migration.includes(line),line);
  assert.match(migration,/event_type,old_status,new_status,revision,metadata/);
  assert.match(migration,/owner_cancelled_before_dispatch/);
});

test("service-only cancellation has owner auth, clear UI warning and no provider writes",()=>{
  assert.match(migration,/p\.role = 'owner' and p\.status = 'active'/);
  assert.match(migration,/revoke all on function public\.nara_queue_owner_cancel_pending/);
  assert.match(migration,/grant execute on function public\.nara_queue_owner_cancel_pending/);
  assert.match(route,/createAdminSupabase\(\)\.rpc\("nara_queue_owner_cancel_pending"/);
  assert.match(route,/trustedWorkspaceMutation\(request\)/);
  assert.match(desk,/action:"cancel"/);
  assert.match(desk,/NO cancela publicaciones previamente programadas en Buffer o Metricool/);
  assert.doesNotMatch(route,/publishPostNow|sendToBuffer|sendToMetricool/);
});
