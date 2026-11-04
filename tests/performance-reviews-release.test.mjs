import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const source = (path) => readFileSync(new URL("../"+path, import.meta.url), "utf8");
const sql=source("supabase/migrations/20261104090000_perf_reviews_career_plans.sql");
const actions=source("app/desempeno/actions.ts");
const licenceSql=source("supabase/migrations/20261104101000_perf_reviews_entitlement_privacy.sql");
const departureSql=source("supabase/migrations/20261104095000_perf_reviews_departure_cutoff.sql");
const activeSql=source("supabase/migrations/20261104094000_perf_reviews_active_member_guard.sql");
const peerSql=source("supabase/migrations/20261104092000_perf_reviews_peer_candidates.sql");
const page=source("app/desempeno/page.tsx");
const nav=source("lib/navigation-workspaces.ts");
test("persisted cycles, review subjects, scoring and OKR plans use RLS", () => {
  for(const t of ["perf_review_cycles","perf_reviews","perf_review_scores","perf_development_plans","perf_plan_key_results"])
    assert.match(sql,new RegExp("alter table public\\."+t+"\\s+enable row level security"));
  assert.match(sql,/revoke all on public\.perf_review_cycles/);
  assert.match(sql,/grant select on public\.perf_review_cycles/);
});
test("RPCs enforce identity, leader scope and anonymous aggregated 360",()=>{
  assert.match(sql,/perf_is_leader/);
  assert.match(sql,/reviewer_id\s*<>\s*p_target|viewer_id\s*<>\s*p_target/);
  assert.match(sql,/r\.reviewer_id <> auth\.uid\(\)/);
  assert.match(sql,/p_subject = auth\.uid\(\)/);
  assert.match(sql,/pc >= 2/);
  assert.match(peerSql,/security definer/);
  assert.match(activeSql,/perf_active_org_member/);
  assert.match(activeSql,/perf_active_member/);
  assert.match(activeSql,/m\.active/);
  assert.match(departureSql,/departure_access_allowed/);
  assert.match(departureSql,/perf_active_member/);
  assert.match(departureSql,/perf_is_org_admin/);
  assert.match(departureSql,/perf_is_leader/);
  assert.match(departureSql,/perf_peer_candidates/);
  assert.match(licenceSql,/org_module_access/);
  assert.match(licenceSql,/codezero_private\.perf_active_member/);
  assert.match(licenceSql,/drop policy if exists perf_reviews_read/);
  assert.match(licenceSql,/kind in \('self','manager'\)/);
  assert.match(licenceSql,/commercial_modules/);
  assert.match(licenceSql,/false,'perf-20261104'/);
  assert.match(peerSql,/own_team\.team_id/);
  assert.match(peerSql,/other\.active/);
  assert.match(peerSql,/revoke all on function public\.perf_peer_candidates/);
  assert.match(sql,/mgr\*0\.5/);
  assert.match(sql,/selfv\*0\.2/);
  assert.match(sql,/peer_ok\*0\.3/);
});
test("server mutations fail closed and support cycles, scores and plans",()=>{
  for(const fn of ["createReviewCycle","setReviewCycleState","startReview","saveReview","getSkillsGap","upsertPlan"])assert.match(actions,new RegExp("function "+fn+"\\("));
  assert.ok((actions.match(/performanceReviewsEnabled\(\)/g)??[]).length >= 5);
  assert.match(actions,/p_state: "open"/);
});
test("only enterprise members get navigation, and owner manages cycles",()=>{
  assert.match(nav,/c\.performance/);
  assert.match(nav,/\/desempeno/);
  assert.match(page,/role === "owner" \|\| m\.role === "admin"/);
  assert.match(page,/CycleForm/);
  assert.match(page,/CycleStatusButton/);
  assert.match(page,/cycleActive/);
  assert.match(page,/kind="peer"/);
  assert.match(page,/perf_peer_candidates/);
  assert.match(page,/kind="direct_report"/);
  assert.match(source("app/desempeno/layout.tsx"),/notFound\(\)/);
  assert.match(source("lib/perf/feature.ts"),/GARCILOGA_PERFORMANCE_REVIEWS/);
});
test("Factory QA source stays isolated from release",()=>{
  assert.doesNotMatch(actions,/nara-qa|qa-master|factory\/run/);
  assert.doesNotMatch(nav,/fabrica-de-willy/);
});
