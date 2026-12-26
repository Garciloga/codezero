import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const policy=readFileSync(new URL("../supabase/migrations/20261105121500_nara_standing_autonomy_policy.sql",import.meta.url),"utf8");
const claim=readFileSync(new URL("../supabase/migrations/20261105123000_nara_standing_policy_dispatch_guard.sql",import.meta.url),"utf8");
const weekly=readFileSync(new URL("../supabase/migrations/20261105130000_nara_weekly_organic_quota.sql",import.meta.url),"utf8");
const revision=readFileSync(new URL("../supabase/migrations/20261105124500_nara_autonomous_quota_revision_fix.sql",import.meta.url),"utf8");
const route=readFileSync(new URL("../app/api/admin/nara-publications/route.ts",import.meta.url),"utf8");
const desk=readFileSync(new URL("../app/components/nara-publications-desk.tsx",import.meta.url),"utf8");
const settings=readFileSync(new URL("../app/components/nara-autonomy-settings.tsx",import.meta.url),"utf8");

test("standing autonomy is owner configurable, revocable and organic with zero paid spend",()=>{
 assert.match(policy,/marketing_autonomy_policy/);
 assert.match(policy,/enabled boolean not null default false/);
 assert.match(policy,/paid_spend_allowed boolean not null default false check \(paid_spend_allowed = false\)/);
 assert.match(policy,/p\.role='owner' and p\.status='active'/);
 assert.match(policy,/max_posts_per_day between 1 and 6/);
 assert.match(policy,/revoke all on function public\.nara_queue_owner_set_autonomy/);
 assert.match(policy,/grant execute on function public\.nara_queue_owner_set_autonomy/);
});
test("Nara schedules inside the queue without a per-post approval step",()=>{
 assert.match(policy,/create or replace function public\.nara_queue_autonomous_schedule/);
 assert.match(policy,/not v_policy\.enabled/);
 assert.match(policy,/autonomous_policy_scheduled/);
 assert.match(policy,/authorization_source='standing_policy'/);
 assert.match(policy,/approved_by=v_policy\.owner_id/);
 assert.match(policy,/v_job\.payload->'media'/);
 assert.match(revision,/j\.id <> v_job\.id/);
 assert.doesNotMatch(policy,/http_post|metricool\.com|buffer\.com|publishNow/);
});
test("pausing or changing policy prevents an older autonomous job from being claimed",()=>{
 assert.match(claim,/where p\.workspace_id='garciloga-marketing' for share/);
 assert.match(claim,/v_policy\.enabled is true/);
 assert.match(claim,/j\.autonomy_policy_revision = v_policy\.revision/);
 assert.match(claim,/j\.approved_by = v_policy\.owner_id/);
});
test("owner uses a standing policy rather than approving each scheduled post",()=>{
 assert.match(route,/action === "autonomy_settings"/);
 assert.match(route,/nara_queue_owner_set_autonomy/);
 assert.match(route,/nara_queue_autonomous_schedule/);
 assert.match(route,/GARCILOGA_NARA_AUTONOMOUS_SCHEDULING_ENABLED/);
 assert.match(settings,/sin tu aprobación individual/);
 assert.match(settings,/Puedes cambiar las reglas o pausar/);
 assert.match(desk,/NaraAutonomySettings/);
 assert.doesNotMatch(route,/sendToMetricool|sendToBuffer|publishPostNow/);
});

test("hard cap of three organic posts per CDMX week is enforced atomically",()=>{
 assert.match(weekly,/v_approved_week bigint/);
 assert.match(weekly,/date_trunc\('week',j\.due_at at time zone 'America\/Mexico_City'\)/);
 assert.match(weekly,/if v_approved_week >= 3 then return false/);
 assert.match(weekly,/j\.id <> v_job\.id/);
 assert.match(weekly,/v_policy\.max_posts_per_day/);
 assert.match(weekly,/for update/);
});
