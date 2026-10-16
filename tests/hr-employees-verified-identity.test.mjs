import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";

const sql = readFileSync(new URL(
 "../docs/hr-employees/20261016_hr_verified_identity.DRAFT.sql",import.meta.url),"utf8");
const fixture = readFileSync(new URL(
 "../scripts/hr-employees-db-check.mjs",import.meta.url),"utf8");

test("trusted Identity receipt is not writable by ordinary authenticated HR managers",()=>{
  assert.match(sql,/create function public\.hr_acknowledge_verified_identity/);
  assert.match(sql,/revoke all on function public\.hr_acknowledge_verified_identity\([\s\S]*?from public,anon,authenticated/);
  assert.match(sql,/grant execute on function public\.hr_acknowledge_verified_identity\([\s\S]*?to service_role/);
  assert.doesNotMatch(sql,/grant execute[\s\S]*?to authenticated/i);
});
test("HR activation requires matching verified Auth email, membership and requested intent",()=>{
  for(const gate of [
   "u.id=p_user", "lower(u.email)=v_email",
   "u.email_confirmed_at is not null",
   "i.id=p_intent", "i.employee_id=p_employee","i.organization_id=p_org",
   "m.organization_id=p_org","m.user_id=p_user","m.active",
   "p.status='active'","o.active",
   "HR_IDENTITY_UNVERIFIED_EMAIL","HR_IDENTITY_MEMBERSHIP_REQUIRED",
  ]) assert.ok(sql.includes(gate),gate);
});
test("activation is idempotent and solely records an HR event",()=>{
  assert.match(sql,/v_record\.status='active' and v_record\.invitation_status='accepted'/);
  assert.match(sql,/v_record\.auth_user_id=p_user/);
  assert.match(sql,/action,data,version\)[\s\S]*?'activated'/);
  assert.doesNotMatch(sql,/^\s*create\s+user\b|^\s*(?:update|insert\s+into)\s+auth\.users\b|auth\.admin|inviteUserByEmail|stripe\.|sendgrid/im);
});
test("disposable DB fixture checks client denial, trusted activation, replay and lifecycle",()=>{
  for(const word of [
   "set role authenticated","set role service_role",
   "HR administrator cannot authorize Identity acceptance",
   "trusted callback rejects mismatched email",
   "verified Identity acknowledgment activates pending employee",
   "verified callback retry is idempotent",
   "Identity email must actually be confirmed in Auth",
   "unrecognized invitation intent cannot be accepted",
   "cross-tenant Identity acknowledgment is rejected",
   "select public.hr_terminate_employee",
   "select public.hr_reactivate_employee",
  ]) assert.ok(fixture.includes(word),word);
});
