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
   "identity_invitation.id=p_identity_invitation",
   "identity_invitation.organization_id=p_org",
   "identity_invitation.email=v_email",
   "identity_invitation.accepted_user_id=p_user",
   "identity_invitation.accepted_at is not null",
   "identity_invitation.revoked_at is null",
   "identity_invitation.accepted_at < identity_invitation.expires_at",
   "identity_invitation.accepted_at >= intent.created_at",
   "HR_IDENTITY_INVITATION_NOT_ACCEPTED",
   "HR_IDENTITY_LINK_REQUIRED",
   "link.intent_id=p_intent",
   "link.organization_id=p_org",
   "link.employee_id=p_employee",
   "link.identity_invitation_id=p_identity_invitation",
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
   "unaccepted Identity invitation cannot activate HR employee",
   "accepted Identity invitation without trusted intent link is rejected",
   "trusted Identity adapter links exact invitation to durable HR intent",
   "same Identity-to-HR invitation link is idempotent",
   "HR administrator cannot forge an Identity invitation handoff link",
   "linked Identity invitation cannot be silently replaced",
   "expired unused Identity invitation cannot permanently bind an HR intent",
   "already accepted Identity invitation predating HR intent cannot be linked",
   "service_role cannot delete private HR Identity links",
   "service_role cannot directly rewrite private HR Identity links",
   "service_role cannot bypass the Identity-link RPC via direct inserts",
   "service_role cannot read private HR Identity link records directly",
   "unknown HR intent cannot be linked",
   "Identity invitation ID cannot be forged",
   "revoked Identity invitation cannot activate an employee",
   "expired Identity invitation cannot activate HR employee",
   "Identity acceptance predating HR intention is not valid proof",
   "Identity email must actually be confirmed in Auth",
   "unrecognized invitation intent cannot be accepted",
   "cross-tenant Identity acknowledgment is rejected",
   "select public.hr_terminate_employee",
   "select public.hr_reactivate_employee",
  ]) assert.ok(fixture.includes(word),word);
});

test("only the exact six-argument, service-only invitation acceptance contract is exposed",()=>{
  const signature=/uuid,uuid,uuid,uuid,uuid,text/g;
  assert.equal((sql.match(signature)??[]).length,2,"revoked and granted signature must agree");
  assert.doesNotMatch(sql,/hr_acknowledge_verified_identity\(\s*uuid,uuid,uuid,uuid,text\s*\)/);
  assert.match(sql,/e\.data->>'identityInvitationId'=p_identity_invitation::text/);
  assert.match(sql,/e\.data->>'requestId'=p_intent::text/);
  assert.match(sql,/'identityInvitationId',p_identity_invitation,'requestId',p_intent/);
  assert.match(fixture,/create table public\.organization_invitations/);
});

test("Identity-to-HR invitation provenance is durable, private and append-only",()=>{
  const handoff=readFileSync(new URL("../docs/hr-employees/20261016_hr_identity_links.DRAFT.sql",import.meta.url),"utf8");
  assert.match(handoff,/create table public\.hr_identity_invitation_links/);
  assert.match(handoff,/identity_invitation_id uuid not null unique references public\.organization_invitations\(id\)/);
  assert.match(handoff,/intent_id uuid primary key references public\.hr_invitation_intents\(id\)/);
  const schema=readFileSync(new URL("../docs/hr-employees/20261016_hr_records.DRAFT.sql",import.meta.url),"utf8");
  assert.match(schema,/unique\(organization_id,employee_id,id\)/);
  assert.match(handoff,/foreign key \(organization_id,employee_id,intent_id\)[\s\S]*?references public\.hr_invitation_intents\(organization_id,employee_id,id\)/);
  assert.match(fixture,/composite FK, not just the guarded RPC/);
  assert.match(handoff,/create trigger hr_identity_invitation_links_immutable/);
  assert.match(handoff,/create trigger hr_identity_invitation_links_validate/);
  assert.match(handoff,/create function public\.hr_validate_identity_invitation_link\(\) returns trigger/);
  assert.match(handoff,/invitation\.organization_id=new\.organization_id/);
  assert.match(handoff,/invitation\.email=v_email/);
  assert.match(handoff,/if not found then return new; end if;/);
  assert.match(fixture,/HR_IDENTITY_INVITATION_MISMATCH/);
  assert.match(handoff,/alter table public\.hr_identity_invitation_links enable row level security/);
  assert.match(handoff,/revoke all on public\.hr_identity_invitation_links from public,anon,authenticated,service_role/);
  assert.match(handoff,/revoke all on function public\.hr_link_identity_invitation\(uuid,uuid,uuid,uuid\)[\s\S]*?from public,anon,authenticated/);
  assert.match(handoff,/grant execute on function public\.hr_link_identity_invitation\(uuid,uuid,uuid,uuid\)[\s\S]*?to service_role/);
  assert.match(handoff,/if v_existing=p_identity_invitation then return p_identity_invitation/);
  assert.match(handoff,/raise exception 'HR_IDENTITY_LINK_CONFLICT'/);
  assert.match(fixture,/service_role cannot bypass the Identity-link RPC via direct inserts/);
  assert.match(fixture,/service_role cannot read private HR Identity link records directly/);
  assert.match(fixture,/HR_HISTORY_IMMUTABLE/);
  assert.match(handoff,/invitation\.accepted_at is null and invitation\.expires_at>now\(\)/);
  assert.match(handoff,/invitation\.accepted_at>=v_intent\.created_at/);
  assert.match(handoff,/invitation\.accepted_at<invitation\.expires_at/);
});
