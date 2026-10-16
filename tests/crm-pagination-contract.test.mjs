import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const page = readFileSync("app/crm/page.tsx","utf8");
const exportApi = readFileSync("app/api/crm/report/route.ts","utf8");
const entities = [
  "crm_accounts","crm_contacts","crm_opportunities","crm_tasks",
  "crm_activities","crm_success_plans","crm_leads","crm_onboarding_milestones",
];

test("all CRM section pages use tenant filtering and deterministic two-key ordering",()=>{
  for(const table of entities) {
    const line=page.split("\n").find(x=>x.includes('db.from("'+table+'")'));
    assert.ok(line,"Missing "+table);
    assert.match(line,/\.eq\("organization_id",org\)/,table);
    assert.match(line,/\.order\("(?:created_at|occurred_at)",\{ascending:false\}\)\.order\("id",\{ascending:false\}\)/,table);
    assert.match(line,/\.range\(offset,offset\+100\)/,table);
  }
});

test("CRM section UI displays only 100 and probes row 101 for next-page correctness",()=>{
  assert.match(page,/const hasNextPage\s*=\s*page\s*<\s*9999[\s\S]*?\.some\(result=>\(result\.data\?\.length\?\?0\)>100\)/);
  assert.match(page,/const ids=accountsResult\.data\?\.slice\(0,100\)/);
  for(const result of ["accountsResult","contactsResult","oppsResult","tasksResult","activitiesResult","plansResult","leadsResult","milestonesResult"]) {
    assert.ok(page.includes('('+result+'.data ?? []).slice(0,100)'),result+" should not display probe row");
  }
});

test("CSV export uses deterministic order, bounded pages, and cross-company guards",()=>{
  assert.match(exportApi,/\.eq\("organization_id",org\)/);
  assert.match(exportApi,/\.order\("created_at",\{ascending:false\}\)\.order\("id",\{ascending:false\}\)/);
  assert.match(exportApi,/\.range\(from,from\+PAGE_SIZE-1\)/);
  assert.match(exportApi,/const PAGE_SIZE = 500/);
  assert.match(exportApi,/crmCanRead\(member\.data\.role\)/);
  assert.match(exportApi,/Cache-Control":"private, no-store, max-age=0"/);
});

test("audit entries are stabilized by an immutable primary key",()=>{
  assert.match(page,/db\.from\("crm_audit"\)[^\n]*\.order\("occurred_at",\{ascending:false\}\)\.order\("id",\{ascending:false\}\)/);
});

test("onboarding progress uses complete organization-scoped SQL counts, not page rows",()=>{
  const migration=readFileSync("supabase/migrations/20261016150000_crm_customer_evidence.sql","utf8");
  assert.match(migration,/create\s+view\s+public\.crm_onboarding_summary\s+with\s*\(security_invoker\s*=\s*true\)/i);
  assert.match(migration,/count\(m\.id\)\s+filter\s*\(where\s+m\.status\s*=\s*'done'\)/i);
  assert.match(page,/const totals=onboardingSummary\.find\(x=>x\.account_id===a\.id\)/);
  assert.match(page,/Math\.round\(100\*totals\.completed_count\/totals\.milestone_count\)/);
  assert.doesNotMatch(page,/crmOnboardingProgress\(companyMilestones/);
});
