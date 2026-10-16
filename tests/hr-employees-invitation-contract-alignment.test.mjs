import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  HrEmployeeLedger, HR_CSV_TEMPLATE,
} from "../lib/hr-employees/domain.ts";

const fixture = file => readFileSync(new URL("../" + file, import.meta.url),"utf8");
const id = n => "00000000-0000-4000-8000-" + String(n).padStart(12,"0");
const org=id(19);
const actor={userId:id(1),organizationId:org,active:true,
  permissions:["hr:read","hr:write","hr:import","hr:terminate","hr:invite"]};

test("SQL and domain adapters use durable invitation intent IDs, never audit event IDs", () => {
  let n=30;
  const ledger=new HrEmployeeLedger(()=>"2026-10-16T00:00:00Z",
    ()=>id(++n),receipt=>receipt.verifierToken==="trusted-fixture");
  const e=ledger.create(actor,org,{
    code:"INV01",fullName:"Ana",email:"ana@example.com",
    jobTitle:"Analista",startDate:"2026-01-01",
  });
  const requested=ledger.requestInvitations(actor,org,[e.id])[0];
  const audit=ledger.audit(actor,org,e.id)
    .find(x=>x.action==="invitation_requested");
  assert.ok(audit);
  assert.equal(audit.data.requestId,requested.requestId);
  assert.notEqual(audit.id,requested.requestId);
  const sql=fixture("docs/hr-employees/20261016_hr_workflows.DRAFT.sql");
  const verify=fixture("docs/hr-employees/20261016_hr_verified_identity.DRAFT.sql");
  const endpoint=fixture("app/api/hr-employees/[organizationId]/invitations/route.ts");
  assert.match(sql,/v_intent := pg_catalog\.gen_random_uuid\(\)/);
  assert.match(sql,/jsonb_build_object\('requestId',v_intent\)/);
  assert.match(sql,/values \(v_intent,p_org,v_employee\.id,v_event\)/);
  assert.doesNotMatch(sql,/returning id into v_intent/);
  assert.match(sql,/request_id:=v_intent/);
  assert.match(verify,/i\.id=p_intent/);
  assert.match(endpoint,/requestId: item\.request_id/);
});
test("receipt replay with event ID is forbidden, receipt with intention ID is accepted",()=>{
  let n=45;
  const ledger=new HrEmployeeLedger(()=>"2026-10-16T00:00:00Z",
    ()=>id(++n),receipt=>receipt.verifierToken==="trusted-fixture");
  const row=ledger.create(actor,org,{
    code:"INV02",fullName:"Mario",email:"mario@example.com",
    jobTitle:"Analista",startDate:"2026-01-01",
  });
  const intent=ledger.requestInvitations(actor,org,[row.id])[0];
  const event=ledger.audit(actor,org,row.id)
    .find(x=>x.action==="invitation_requested");
  assert.ok(event);
  const current=ledger.get(actor,org,row.id);
  const receipt={
    employeeId:row.id,organizationId:org,
    identityUserId:id(99),identityInvitationId:id(901),requestId:event.id,
    expectedVersion:current.version,verifiedEmail:current.email,
    verifierToken:"trusted-fixture",
  };
  assert.throws(()=>ledger.markInvitationAccepted(actor,org,row.id,receipt),
    /HR_IDENTITY_PROOF_REQUIRED/);
  assert.throws(()=>ledger.markInvitationAccepted(actor,org,row.id,
    {...receipt,requestId:intent.requestId,identityInvitationId:"invalid"}),/HR_IDENTITY_PROOF_REQUIRED/);
  assert.equal(ledger.markInvitationAccepted(actor,org,row.id,
    {...receipt,requestId:intent.requestId}).invitationStatus,"accepted");
});
