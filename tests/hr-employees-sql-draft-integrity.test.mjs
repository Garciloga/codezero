import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const draft = name => fs.readFileSync(new URL(
  "../docs/hr-employees/"+name, import.meta.url), "utf8");
const unique = (input, phrase) => input.split(phrase).length - 1;

test("HR record schema has one complete migration transaction and no corrupted SQL fragments", () => {
  const sql = draft("20261016_hr_records.DRAFT.sql");
  assert.equal(unique(sql,"begin;"),1,"only one top-level transaction");
  assert.equal(unique(sql,"commit;"),1,"only one end-of-draft commit");
  assert.equal(unique(sql,"create table public.hr_employee_records"),1);
  assert.equal(unique(sql,"create table public.hr_employee_events"),1);
  assert.equal(unique(sql,"create table public.hr_license_events"),1);
  assert.equal(unique(sql,"create table public.hr_invitation_intents"),1);
  assert.equal(unique(sql,"create function public.hr_create_employee"),1);
  assert.equal(unique(sql,"create function public.hr_terminate_employee"),1);
  assert.equal(unique(sql,"create function public.hr_reactivate_employee"),1);
  assert.match(sql, /employee_code ~ '\^\[A-Za-z0-9\].*?\$'\)/);
  assert.match(sql, /email ~ '\^.*?\$'\)/);
  assert.doesNotMatch(sql, /employee_code ~ '[^'\n]*\),/);
  assert.doesNotMatch(sql, /email ~ '[^'\n]*\),/);
});
test("events and invitation/seat signals have enforced 3-part tenant-scoped foreign keys", () => {
  const sql = draft("20261016_hr_records.DRAFT.sql");
  assert.match(sql,/unique\(organization_id,employee_id,id\)/);
  assert.equal(
    unique(sql,"foreign key(organization_id,employee_id,source_event_id) references public.hr_employee_events(organization_id,employee_id,id)"),2);
  assert.equal(unique(sql,"source_event_id uuid not null unique references public.hr_employee_events(id)"),0);
  assert.match(sql,/enable row level security/);
});
test("HR workflow draft is a single transaction with strictly bounded import dates", () => {
  const sql=draft("20261016_hr_workflows.DRAFT.sql");
  assert.equal(unique(sql,"commit;"),1);
  for(const fn of [
    "hr_import_employees","hr_update_employee",
    "hr_request_invitation_intents","hr_employee_summary",
  ]) assert.equal(unique(sql,"create function public."+fn+"("),1,fn);
  assert.match(sql, /v_new !~ '\^\[0-9\]\{4\}-\[0-9\]\{2\}-\[0-9\]\{2\}\$'/);
  assert.match(sql, /v_row->>'startDate'\) !~ '\^\[0-9\]\{4\}-\[0-9\]\{2\}-\[0-9\]\{2\}\$'/);
  assert.doesNotMatch(sql,/(\^.{0,120})(or v_code !~)/);
  assert.doesNotMatch(sql,/stripe\.|checkout\.sessions|auth\.admin/i);
});


test("HR SQL uses only namespaced advisory locks, not locks on shared organizations rows", () => {
  const sql = draft("20261016_hr_workflows.DRAFT.sql");
  assert.equal(unique(sql, "pg_catalog.pg_advisory_xact_lock("), 2);
  assert.equal(unique(sql, "garciloga:hr:"), 2);
  assert.doesNotMatch(sql, /from public\.organizations[^;]*for update/i);
  assert.equal(unique(sql, "HR_ORGANIZATION_UNAVAILABLE"), 2);
});
test("both HR domain and SQL block email changes after an invitation request", () => {
  const sql = draft("20261016_hr_workflows.DRAFT.sql");
  const source = fs.readFileSync(new URL("../lib/hr-employees/domain.ts", import.meta.url), "utf8");
  assert.match(sql, /v_row\.invitation_status <> 'prepared'/);
  assert.match(sql, /HR_IDENTITY_EMAIL_LOCKED/);
  assert.match(source, /row\.invitationStatus !== "prepared"/);
  assert.match(source, /HR_IDENTITY_EMAIL_LOCKED/);
});


test("lifecycle signals use latest HR transitions, not unrelated employee edits", () => {
  const schema=draft("20261016_hr_records.DRAFT.sql");
  const workflows=draft("20261016_hr_workflows.DRAFT.sql");
  const contract=fs.readFileSync(new URL("../lib/hr-employees/lifecycle-contract.ts",import.meta.url),"utf8");
  const route=fs.readFileSync(new URL("../app/api/hr-employees/[organizationId]/lifecycle/route.ts",import.meta.url),"utf8");
  assert.match(schema,/create index hr_events_lifecycle_latest/);
  assert.equal(unique(workflows,"create function public.hr_latest_lifecycle_versions("),1);
  assert.match(workflows,/e.action in \('terminated','reactivated'\)/);
  assert.match(contract,/latestLifecycleVersion !== event.version/);
  assert.match(route,/hr_latest_lifecycle_versions/);
  assert.match(route,/latestTransition/);
});


test("invitation intents, movement history and license events reject post-creation mutations", () => {
  const sql=draft("20261016_hr_workflows.DRAFT.sql");
  const fixture=fs.readFileSync(new URL("../scripts/hr-employees-db-check.mjs",import.meta.url),"utf8");
  for(const table of ["hr_employee_events","hr_license_events","hr_invitation_intents"]){
    const name=table==="hr_employee_events"?"hr_events_immutable":
      table==="hr_license_events"?"hr_license_immutable":"hr_invitation_intents_immutable";
    assert.ok(sql.includes("create trigger "+name+" before update or delete on public."+table),table);
  }
  assert.match(sql,/HR_HISTORY_IMMUTABLE/);
  assert.match(fixture,/delete from public\.hr_invitation_intents/);
  assert.match(fixture,/update public\.hr_invitation_intents/);
});

test("invitation handoff requestId is identical across immutable audit, intent table and RPC response",()=>{
  const sql=draft("20261016_hr_workflows.DRAFT.sql");
  const fixture=fs.readFileSync(new URL("../scripts/hr-employees-db-check.mjs",import.meta.url),"utf8");
  const domain=fs.readFileSync(new URL("../lib/hr-employees/domain.ts",import.meta.url),"utf8");
  assert.match(sql,/v_intent := pg_catalog\.gen_random_uuid\(\)/);
  assert.match(sql,/jsonb_build_object\('requestId',v_intent\)/);
  assert.match(sql,/values \(v_intent,p_org,v_employee\.id,v_event\)/);
  assert.match(sql,/request_id:=v_intent/);
  assert.doesNotMatch(sql,/returning id into v_intent/);
  assert.match(domain,/event\.data\.requestId = requestId/);
  assert.match(fixture,/e\.data->>'requestId' as audit_request_id/);
  assert.match(fixture,/auditRequest\.rows\[0\]\.intent_id===prepared\.rows\[0\]\.request_id/);
});

test("all HR draft function bodies use complete PL/pgSQL dollar quoting",()=>{
  for(const file of [
    "20261016_hr_records.DRAFT.sql",
    "20261016_hr_workflows.DRAFT.sql",
    "20261016_hr_identity_links.DRAFT.sql",
    "20261016_hr_verified_identity.DRAFT.sql",
  ]){
    const sql=draft(file);
    const functions=(sql.match(/\bcreate function public\./g)??[]).length;
    const open=(sql.match(/\bas \$\$/g)??[]).length;
    const close=(sql.match(/\$\$;/g)??[]).length;
    assert.equal(open,functions,file+" opening dollar delimiter count");
    assert.equal(close,functions,file+" closing dollar delimiter count");
    assert.doesNotMatch(sql,/\bas \$(?!\$)/,file+" malformed opening delimiter");
    assert.doesNotMatch(sql,/\bend \$(?!\$)/,file+" malformed closing delimiter");
  }
});

test("immutable HR audit, license, invitation and Identity link tables deny TRUNCATE",()=>{
  const workflows=draft("20261016_hr_workflows.DRAFT.sql");
  const links=draft("20261016_hr_identity_links.DRAFT.sql");
  for(const [table,trigger] of [
    ["hr_employee_events","hr_events_no_truncate"],
    ["hr_license_events","hr_license_no_truncate"],
    ["hr_invitation_intents","hr_invitation_intents_no_truncate"],
  ]){
    assert.ok(workflows.includes(
      "create trigger "+trigger+" before truncate on public."+table),
      table+" must reject TRUNCATE");
  }
  assert.match(links,/create trigger hr_identity_invitation_links_no_truncate\s+before truncate on public\.hr_identity_invitation_links/);
  const fixture=fs.readFileSync(new URL("../scripts/hr-employees-db-check.mjs",import.meta.url),"utf8");
  assert.match(fixture,/truncate table public\.hr_identity_invitation_links/);
  assert.match(fixture,/HR_HISTORY_IMMUTABLE/);
});
