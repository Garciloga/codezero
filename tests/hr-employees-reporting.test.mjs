import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {
  hrCsvCell, hrMovementsCsv, hrRosterCsv, HR_EXPORT_LIMIT, readHrExportRows,
} from "../lib/hr-employees/reporting.ts";

test("employee CSV correctly quotes UTF-8 and neutralizes spreadsheet formulas", () => {
  const row = {
    id: "e1", employee_code: "EMP-001", full_name: "=HYPERLINK(1)",
    email: "user@example.com", job_title: 'Gerencia, "Norte"',
    department: "  @bad", team: "\t+1", start_date: "2026-01-01",
    status: "active", invitation_status: "accepted",
    termination_date: null, termination_reason: null,
    license_release_on_renewal: false,
  };
  const result = hrRosterCsv([row]);
  assert.ok(result.startsWith("\uFEFF"));
  assert.match(result, /"'=HYPERLINK\(1\)"/);
  assert.match(result, /"'  @bad"/);
  assert.match(result, /"'\t\+1"/);
  assert.match(result, /"Gerencia, ""Norte"""/);
  assert.match(result, /"No"\r\n$/);
  assert.equal(hrCsvCell("-5"), "\"'-5\"");
  assert.equal(result.trim().split("\r\n").length, 2);
});
test("movement CSV exports whitelisted columns only, no arbitrary personal metadata", () => {
  const row = {
    id: "v1", employee_id: "e1", actor_id: "u1", action: "terminated",
    occurred_at: "2026-10-16T00:00:00Z", version: 2,
    data: { confidential: "DO_NOT_EXPORT" },
  };
  const result = hrMovementsCsv([row]);
  assert.match(result, /"terminated"/);
  assert.doesNotMatch(result, /DO_NOT_EXPORT/);
  assert.equal(result.trim().split("\r\n").length, 2);
});
test("exact 1000 rows paginate completely without silently dropping records", async () => {
  const items = Array.from({length:1000},(_,i)=>({id:"e"+i}));
  let calls = 0;
  const result = await readHrExportRows(async (from,to) => {
    calls++;
    return { data: items.slice(from,to+1), count:items.length,error:null };
  },500,HR_EXPORT_LIMIT, e=>e.id);
  assert.equal(result.length,1000);
  assert.equal(calls,2);
  assert.equal(result[999].id,"e999");
});
test("zero-row report, one-row report and limited report have exact sizes", async () => {
  const empty = await readHrExportRows(async()=>({data:[],count:0,error:null}));
  assert.deepEqual(empty,[]);
  const one = await readHrExportRows(async()=>({data:[{id:"first"}],count:1,error:null}),500,HR_EXPORT_LIMIT,e=>e.id);
  assert.deepEqual(one,[{id:"first"}]);
  await assert.rejects(() => readHrExportRows(async()=>({data:[],count:10001,error:null})),
    /HR_EXPORT_TOO_LARGE/);
});
test("failed/missing/change-during-read pagination fails closed", async () => {
  await assert.rejects(() => readHrExportRows(async()=>({data:null,count:1,error:"db down"})),
    /HR_EXPORT_DATA_UNAVAILABLE/);
  await assert.rejects(() => readHrExportRows(async()=>({data:[],count:1,error:null})),
    /HR_EXPORT_INCOMPLETE/);
  const rows = [{id:"a"},{id:"b"},{id:"c"}];
  await assert.rejects(() => readHrExportRows(async (from,to)=>({
    data:rows.slice(from,to+1),count:from===0?3:4,error:null,
  }),2,HR_EXPORT_LIMIT,e=>e.id),/HR_EXPORT_CHANGED_DURING_READ/);
  await assert.rejects(() => readHrExportRows(async(from,to)=>({
    data:from===0?[{id:"a"},{id:"b"}]:[{id:"b"}],count:3,error:null,
  }),2,HR_EXPORT_LIMIT,e=>e.id),/HR_EXPORT_CHANGED_DURING_READ/);
  await assert.rejects(() => readHrExportRows(async()=>({data:[{id:"a"}],count:2,error:null}),0),
    /HR_EXPORT_CONFIG_INVALID/);
});
test("HR export API remains sandbox-only and tenant-scoped", () => {
  const source = fs.readFileSync("app/api/hr-employees/[organizationId]/export/route.ts","utf8");
  for(const marker of [
    "workspaceSandboxEnabled()", "GARCILOGA_HR_EMPLOYEES", "companyContext(organizationId)",
    "!session?.manager", '.eq("organization_id", organizationId)', "private, no-store",
    "readHrExportRows", 'attachment; filename=',
  ]) assert.ok(source.includes(marker), marker);
  assert.doesNotMatch(source,/stripe|inviteUserByEmail|serviceRoleKey/i);
});
