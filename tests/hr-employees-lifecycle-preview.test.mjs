import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { planHrLifecycleChange } from "../lib/hr-employees/lifecycle-contract.ts";

const uuid = n => "00000000-0000-4000-8000-" + String(n).padStart(12,"0");
const org = uuid(100), person = uuid(101), eventId = uuid(102), licenseId = uuid(103);
const personRow = (version,status,release) => ({
  id:person, organizationId:org, version,status,licenseReleaseOnRenewal:release,
});
const eventRow = (version,action) => ({
  id:eventId, organizationId:org, employeeId:person, version,action,
});
const licenseRow = action => ({
  id:licenseId, organizationId:org, employeeId:person, sourceEventId:eventId, event:action,
});

test("read-only lifecycle report rejects stale identity suspensions",()=>{
 const old=planHrLifecycleChange(
  personRow(10,"active",false),eventRow(9,"terminated"),
  licenseRow("release_at_renewal"),uuid(104));
 assert.equal(old.status,"stale");
 assert.equal(old.identity,null);
 assert.equal(old.license,null);
 const current=planHrLifecycleChange(
  personRow(10,"active",false),eventRow(10,"reactivated"),
  licenseRow("cancel_release"),uuid(104));
 assert.equal(current.status,"current");
 assert.equal(current.identity.action,"request_access_review");
});
test("lifecycle endpoint never writes to another module or leaks identity IDs",()=>{
 const src=fs.readFileSync("app/api/hr-employees/[organizationId]/lifecycle/route.ts","utf8");
 for(const clause of [
  "workspaceSandboxEnabled()","GARCILOGA_HR_EMPLOYEES",
  "companyContext(organizationId)","!session?.manager",
  '.eq("organization_id", organizationId)', "planHrLifecycleChange",
  "deliveredToIdentity: false","consumedByBilling: false","private, no-store",
 ]) assert.ok(src.includes(clause),clause);
 assert.match(src,/export async function GET/);
 assert.doesNotMatch(src,/export async function POST|createAdminSupabase|stripe|auth\.admin|inviteUserByEmail/i);
 assert.ok(!src.includes("identityUserId: employee.auth_user_id"));
});
test("lifecycle endpoint has bounded pages and fails closed if joins are missing",()=>{
 const src=fs.readFileSync("app/api/hr-employees/[organizationId]/lifecycle/route.ts","utf8");
 assert.match(src,/const PAGE_SIZE = 50/);
 assert.match(src,/employees\.data\.length !== employeeIds\.length/);
 assert.match(src,/events\.data\.length !== eventIds\.length/);
 assert.match(src,/HR_LIFECYCLE_INCOMPLETE/);
 assert.match(src,/HR_LIFECYCLE_CONTRACT_INVALID/);
});
