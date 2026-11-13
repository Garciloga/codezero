import test from "node:test";import assert from "node:assert/strict";import fs from "node:fs";
const read=p=>fs.readFileSync(p,"utf8");
test("practice routes are off unless sandbox or the explicit production switch is on, origin-checked, rate-limited and use server RPCs",()=>{
 for(const [path,rpc] of [["app/api/learn/draft-practice/route.ts","submit_draft_course_practice"],["app/api/teams/course-unit-review/route.ts","review_draft_course_unit"]]){
  const s=read(path);
  assert.match(s,/if\(!draftCoursesActive\(\)\)return new Response\(null,\{status:404\}\)/,path);
  assert.match(s,/trustedWorkspaceMutation\(req/);assert.match(s,/consumeRateLimit\(/);assert.match(s,/boundedForm\(req,/);
  assert.match(s,/p_actor:ctx\.user\.id/,path+" must take the actor from the session");
  assert.ok(s.includes('rpc("'+rpc+'"'),path);
 }
});
test("learner page reads through RLS and never loads answer keys",()=>{
 const s=read("app/learn/draft-practice/page.tsx");
 assert.match(s,/notFound\(\)/);assert.ok(s.includes("ctx.supabase.from(\"draft_course_units\")"));
 assert.ok(!s.includes("draft_course_unit_keys"));assert.ok(!s.includes("createAdminSupabase"));
});
test("reviewer guide is loaded only for owners, admins or the direct manager",()=>{
 const s=read("app/teams/[organizationId]/person/[userId]/page.tsx");
 assert.match(s,/preview&&\(isAdmin\|\|person\.reports_to===d\.user\.id\)\s*\?createAdminSupabase\(\)\.from\('organization_course_practice_drafts'\)/);
 assert.ok(s.includes("draft_course_unit_keys"));
 assert.ok(!read("app/components/enterprise/draft-unit-review.tsx").includes("use client"));
});
test("sandbox migrations keep publication gated and answer keys unreadable",()=>{
 const imp=read("supabase/sandbox/migrations/20261024120000_draft_course_content_import.sql");
 const flow=read("supabase/sandbox/migrations/20261024130000_draft_course_practice_flow.sql");
 assert.match(imp,/check\(not published or academic_review='approved_by_owner'\)/);
 assert.ok(!/create policy[^;]*draft_course_unit_keys/.test(imp+flow));
 assert.match(flow,/drop policy if exists draft_course_units_published_read/);
 assert.match(flow,/INDEPENDENT_REVIEW_REQUIRED/);assert.match(flow,/UNIT_INCOMPLETE/);assert.match(flow,/PREVIOUS_UNIT_REQUIRED/);
 for(const f of [imp,flow])assert.match(f,/^-- SANDBOX ONLY/);
});
