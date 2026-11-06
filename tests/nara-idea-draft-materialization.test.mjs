import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {assessEditorialScheduling} from "../lib/nara/editorial-scheduling-readiness.ts";

const migration=readFileSync(new URL("../supabase/migrations/20261105151500_nara_weekly_ideas_to_drafts.sql",import.meta.url),"utf8");
const fix=readFileSync(new URL("../supabase/migrations/20261105153500_nara_draft_partial_unique_conflict.sql",import.meta.url),"utf8");
const cron=readFileSync(new URL("../app/api/cron/nara-editorial-plan/route.ts",import.meta.url),"utf8");
const api=readFileSync(new URL("../app/api/admin/nara-editorial/route.ts",import.meta.url),"utf8");
const ui=readFileSync(new URL("../app/components/nara-editorial-ideas.tsx",import.meta.url),"utf8");
const safeSchedule=readFileSync(new URL("../supabase/migrations/20261105155000_nara_autonomous_verified_week_scheduling.sql",import.meta.url),"utf8");

test("weekly ideas have unique internal draft provenance",()=>{
  assert.match(migration,/editorial_idea_id uuid/);
  assert.match(migration,/references nara\.editorial_weekly_ideas\(id\) on delete restrict/);
  assert.match(migration,/nara_jobs_editorial_idea_once/);
  assert.match(migration,/on nara\.publication_jobs\(editorial_idea_id\) where editorial_idea_id is not null/);
  assert.match(migration,/on conflict\(editorial_idea_id\) where editorial_idea_id is not null do nothing/);
  assert.match(fix,/on conflict\(editorial_idea_id\) where editorial_idea_id is not null do nothing/);
});
test("transaction materializes only private drafts with empty media and no approval or dispatch",()=>{
  assert.match(migration,/create or replace function public\.nara_editorial_materialize_drafts/);
  assert.match(migration,/pg_advisory_xact_lock/);
  assert.match(migration,/v_seen_slots/);
  assert.match(migration,/duplicate_draft_slot/);
  assert.match(migration,/'draft',v_idea\.id/);
  assert.match(migration,/'media','\[\]'::jsonb/);
  assert.match(migration,/editorial_draft_materialized/);
  assert.match(migration,/'no_provider_contact',true/);
  assert.match(migration,/'zero_spend',true/);
  assert.doesNotMatch(migration,/createPost|nara_buffer_claim_next|status='scheduled'/);
});
test("only active delegated owner with a no-spend policy can create next-week drafts",()=>{
  assert.match(migration,/p\.role='owner' and p\.status='active'/);
  assert.match(migration,/v_policy\.enabled is not true/);
  assert.match(migration,/v_policy\.paid_spend_allowed is not false/);
  assert.match(migration,/date_trunc\('week',v_due at time zone 'America\/Mexico_City'\)/);
  assert.match(migration,/v_due<now\(\)\+interval '1 hour'/);
  assert.match(migration,/revoke all on function public\.nara_editorial_materialize_drafts/);
  assert.match(migration,/to service_role/);
  assert.match(migration,/nara_editorial_service_week/);
});
test("cron is opt-in and checks server allowlist, canonical hash and remote-free semantics",()=>{
  assert.match(cron,/GARCILOGA_NARA_EDITORIAL_DRAFTS_ENABLED==="1"/);
  assert.match(cron,/GARCILOGA_NARA_EDITORIAL_PLAN_ENABLED!=="1"/);
  assert.match(cron,/nara_editorial_service_week/);
  assert.match(cron,/SAVED_TARGET_DISCONNECTED/);
  assert.match(cron,/buildDraft/);
  assert.match(cron,/nara_editorial_materialize_drafts/);
  assert.match(cron,/draftsCreated/);
  assert.match(cron,/published:false,scheduled:scheduledCreated>0/);
  assert.doesNotMatch(cron,/publishPostNow|scheduleBufferOnce|metricoolCreatePost/);
});
test("owner sees next week's generated ideas without confusing them with social posts",()=>{
  assert.match(api,/nextWeek/);
  assert.match(api,/preparedNextWeekIdeas/);
  assert.match(ui,/plan\.preparedNextWeekIdeas/);
  assert.match(ui,/no envían contenido a Buffer ni a Metricool/);
});

test("phase 18: verified handover gates owner-delegated weekly scheduling",()=>{
  assert.match(safeSchedule,/public\.nara_editorial_schedule_safe_week/);
  assert.match(safeSchedule,/p\.role='owner' and p\.status='active'/);
  assert.match(safeSchedule,/active_executor<>'backend'/);
  assert.match(safeSchedule,/cutover_verified_until<=now\(\)/);
  assert.match(safeSchedule,/v_handover\.valid_until<=now\(\)/);
  assert.match(safeSchedule,/v_handover\.week_start is distinct from p_week_start/);
  assert.match(safeSchedule,/v_handover\.scheduled_external_this_week\+v_internal>=3/);
  assert.match(safeSchedule,/j\.provider='buffer' and j\.channel='linkedin'/);
  assert.match(safeSchedule,/j\.account_id=v_handover\.buffer_channel_id/);
  assert.match(safeSchedule,/public\.nara_queue_autonomous_schedule\(v_job\.id\)/);
  assert.match(safeSchedule,/revoke all on function public\.nara_editorial_schedule_safe_week/);
  assert.match(safeSchedule,/to service_role/);
  assert.doesNotMatch(safeSchedule,/createPost\(|fetch\(|sendToMetricool|insert into nara\.buffer_outbound_attempts/);
});
test("phase 18: editorial cron opt-in schedules internally, never sends to providers",()=>{
  assert.match(cron,/GARCILOGA_NARA_EDITORIAL_AUTOSCHEDULE_ENABLED==="1"/);
  assert.match(cron,/GARCILOGA_NARA_EDITORIAL_DRAFTS_ENABLED!=="1"/);
  assert.match(cron,/nara_editorial_schedule_safe_week/);
  assert.match(cron,/schedulingMode=count>0/);
  assert.match(cron,/published:false,scheduled:scheduledCreated>0/);
  assert.match(cron,/providerContacted:false/);
});

test("phase 19: owner scheduling diagnostic cannot authorize publishing or silently transfer executor",()=>{
  const base={
    enabled:true,draftsEnabled:true,planEnabled:true,activePublisher:"chatgpt",
    backendReady:false,policyEnabled:true,paidSpendAllowed:false,
    linkedinAllowed:true,bufferTargetConfigured:true,handoverAttested:false,
    evidenceWeek:"2026-11-09",evidenceValidUntil:null,
    declaredExternalPosts:2,nextWeek:"2026-11-09",
    observedAt:"2026-11-05T18:00:00.000Z"
  };
  const blocked=assessEditorialScheduling(base);
  assert.equal(blocked.canRequestInternalScheduling,false);
  assert.equal(blocked.providerPublishAllowed,false);
  assert.equal(blocked.internalSchedulingOnly,true);
  assert.ok(blocked.blockerCodes.includes("PUBLISHER_HANDOVER_NOT_COMPLETE"));
  assert.ok(blocked.blockerCodes.includes("HANDOVER_EVIDENCE_MISSING_OR_EXPIRED"));

  const ready=assessEditorialScheduling({
    ...base,activePublisher:"backend",backendReady:true,
    handoverAttested:true,evidenceValidUntil:"2026-11-05T18:10:00.000Z"
  });
  assert.equal(ready.canRequestInternalScheduling,true);
  assert.equal(ready.remainingWeeklySlotsUpperBound,1);
  assert.equal(ready.providerPublishAllowed,false);

  const full=assessEditorialScheduling({
    ...base,activePublisher:"backend",backendReady:true,
    handoverAttested:true,evidenceValidUntil:"2026-11-05T18:10:00.000Z",
    declaredExternalPosts:3
  });
  assert.equal(full.canRequestInternalScheduling,false);
  assert.ok(full.blockerCodes.includes("ORGANIC_WEEKLY_CAP_REACHED"));
});
test("phase 19: readiness visible only through guarded owner editorial API",()=>{
  assert.match(api,/nara_queue_owner_handover_status/);
  assert.match(api,/nara_queue_owner_get_autonomy/);
  assert.match(api,/assessEditorialScheduling/);
  assert.match(api,/schedulingReadiness/);
  assert.match(ui,/plan\\.schedulingReadiness/);
  assert.match(ui,/No implica publicación ni traspaso automático/);
});
