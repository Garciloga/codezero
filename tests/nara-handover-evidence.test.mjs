import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";

const sql=readFileSync(new URL("../supabase/migrations/20261105143000_nara_verified_handover_evidence.sql",import.meta.url),"utf8");
const api=readFileSync(new URL("../app/api/admin/nara-publications/route.ts",import.meta.url),"utf8");
const ui=readFileSync(new URL("../app/components/nara-publications-desk.tsx",import.meta.url),"utf8");

test("handover evidence is private, owner-attributed and immutable",()=>{
 assert.match(sql,/create table if not exists nara\.marketing_handover_evidence/);
 assert.match(sql,/enable row level security/);
 assert.match(sql,/revoke all on nara\.marketing_handover_evidence from public,anon,authenticated/);
 assert.match(sql,/grant select,insert on nara\.marketing_handover_evidence to service_role/);
 assert.match(sql,/new\.owner_id and p\.role='owner' and p\.status='active'/);
 assert.match(sql,/nara_handover_immutable before update or delete/);
 assert.match(sql,/execute function nara\.reject_record_mutation/);
});
test("snapshot must cover paused autopilot, Buffer, Metricool, account and week",()=>{
 assert.match(sql,/automation_id='6aebd8374f4c8191a1a8a5a1ec79bc7f'/);
 assert.match(sql,/automation_disabled_at/);
 assert.match(sql,/buffer_verified_at/);
 assert.match(sql,/metricool_verified_at/);
 assert.match(sql,/metricool_account_separation_checked/);
 assert.match(sql,/buffer_pages_complete/);
 assert.match(sql,/conflicting_posts=0/);
 assert.match(sql,/scheduled_external_this_week/);
 assert.match(sql,/week_start date not null/);
 assert.match(sql,/new\.valid_until>new\.verified_at\+interval '15 minutes'/);
});
test("no backend switch without evidence and no outbox without valid short-lived evidence",()=>{
 assert.match(sql,/nara_backend_requires_handover/);
 assert.match(sql,/active_executor<>'backend' or handover_evidence_id is not null/);
 assert.match(sql,/nara_require_handover_on_attempt before insert/);
 assert.match(sql,/v_handover\.valid_until<=now\(\)/);
 assert.match(sql,/v_handover\.verified_at<now\(\)-interval '15 minutes'/);
 assert.match(sql,/v_job\.account_id is distinct from v_handover\.buffer_channel_id/);
 assert.match(sql,/v_job\.account_identity is distinct from v_handover\.account_identity/);
 assert.match(sql,/v_handover\.scheduled_external_this_week \+/);
 assert.match(sql,/v_handover\.week_start/);
 assert.match(sql,/nara_buffer_claim_next/);
 assert.match(sql,/nara_buffer_verify_attempt/);
});
test("owner-only status never exposes credentials or provides a handover mutation",()=>{
 assert.match(sql,/create or replace function public\.nara_queue_owner_handover_status/);
 assert.match(sql,/revoke all on function public\.nara_queue_owner_handover_status/);
 assert.match(sql,/to service_role/);
 assert.match(api,/nara_queue_owner_handover_status/);
 assert.match(ui,/handover_attested/);
 assert.match(ui,/Sin constancia vigente/);
 assert.match(ui,/constancia operativa/);
 assert.doesNotMatch(api,/export async function PUT|nara_queue_owner_start_handover|set_executor/);
});
