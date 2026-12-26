import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {mexicoWeekStart} from "../lib/nara/weekly-calendar.ts";
import {extractEditorialEvidence} from "../lib/nara/editorial-evidence.ts";

const sql=readFileSync(new URL("../supabase/migrations/20261105144500_nara_autonomous_weekly_ideas.sql",import.meta.url),"utf8");
const cron=readFileSync(new URL("../app/api/cron/nara-editorial-plan/route.ts",import.meta.url),"utf8");
const api=readFileSync(new URL("../app/api/admin/nara-editorial/route.ts",import.meta.url),"utf8");

test("Mexico City weeks start on local Monday, not UTC Monday",()=>{
 assert.equal(mexicoWeekStart(new Date("2026-11-05T19:20:00Z")),"2026-11-02");
 assert.equal(mexicoWeekStart(new Date("2026-11-09T05:59:59Z")),"2026-11-02");
 assert.equal(mexicoWeekStart(new Date("2026-11-09T06:00:00Z")),"2026-11-09");
 assert.throws(()=>mexicoWeekStart(new Date("invalid")),/INVALID_WEEK_INSTANT/);
});
test("editorial evidence excludes invalid source metrics and unrecognized content",()=>{
 const result=extractEditorialEvidence([
  {preview_text:"Cada decisión abre un camino. ¿Qué harías?",channel:"linkedin",due_at:"2026-11-07T10:00:00Z"},
  {preview_text:"spam",channel:"linkedin",due_at:"2026-11-07T10:00:00Z"}
 ],[
  {provider:"buffer",channel:"linkedin",topic:"teams",impressions:190,
   interactions:10,observed_at:"2026-11-05T10:00:00Z"},
  {provider:"buffer",channel:"linkedin",topic:"teams",impressions:40,
   interactions:80,observed_at:"2026-11-05T10:00:00Z"}
 ]);
 assert.equal(result.history.length,1);
 assert.equal(result.history[0].topic,"decisions");
 assert.equal(result.signals.length,1);
 assert.equal(result.signals[0].impressions,190);
});
test("weekly concepts are immutable, global three-slot maximum and idea-only",()=>{
 assert.match(sql,/unique \(workspace_id,week_start,slot\)/);
 assert.match(sql,/slot between 1 and 3/);
 assert.match(sql,/status text not null default 'idea_only' check \(status='idea_only'\)/);
 assert.match(sql,/jsonb_array_length\(p_ideas\) not between 1 and 3/);
 assert.match(sql,/pg_advisory_xact_lock/);
 assert.match(sql,/nara_editorial_ideas_immutable/);
 assert.match(sql,/execute function nara\.reject_record_mutation/);
 assert.match(sql,/revoke all on nara\.editorial_weekly_ideas from public,anon,authenticated/);
 assert.match(sql,/grant select,insert on nara\.editorial_weekly_ideas to service_role/);
 assert.match(sql,/p\.role='owner' and p\.status='active'/);
 assert.match(sql,/v_policy\.paid_spend_allowed is not false/);
});
test("cron is disabled by default, owner-scoped, server-secret protected and never publishes",()=>{
 for(const key of [
  "GARCILOGA_NARA_QUEUE_ENABLED",
  "GARCILOGA_NARA_EDITORIAL_PLAN_ENABLED",
  "GARCILOGA_NARA_OWNER_ID","CRON_SECRET"
 ])assert.match(cron,new RegExp(key));
 assert.match(cron,/timingSafeEqual/);
 assert.match(cron,/createHmac\("sha256"/);
 assert.match(cron,/nara_editorial_prepare_week/);
 assert.match(cron,/nara_queue_owner_get_autonomy/);
 assert.match(cron,/extractEditorialEvidence/);
 assert.match(cron,/planOrganicEditorial/);
 assert.match(cron,/requiresExternalReconciliation:true/);
 assert.match(cron,/published:false,scheduled:scheduledCreated>0/);
 assert.doesNotMatch(cron,/export async function POST|createPost\(|nara_buffer_claim_next|sendToMetricool/);
});
test("owner editorial UI API reads saved weekly ideas, but does not schedule them",()=>{
 assert.match(api,/nara_editorial_owner_week/);
 assert.match(api,/mexicoWeekStart/);
 assert.match(api,/savedWeeklyIdeas/);
 assert.match(api,/published:false/);
 assert.doesNotMatch(api,/export async function POST|sendToBuffer|publishPostNow/);
});
