import test from "node:test";
import assert from "node:assert/strict";
import {
  HrEmployeeLedger, HrError, HR_CSV_TEMPLATE, HR_MAX_IMPORT_ROWS,
  previewEmployeeCsv, validateEmployee, requireHrAccess,
} from "../lib/hr-employees/domain.ts";

const uuid = n => "00000000-0000-4000-8000-" + String(n).padStart(12, "0");
const orgA = uuid(11), orgB = uuid(12);
const admin = (organizationId = orgA) => ({
  userId: uuid(1), organizationId, active: true,
  permissions: ["hr:read", "hr:write", "hr:import", "hr:terminate", "hr:invite"],
});
const blocked = { userId: uuid(2), organizationId: orgA, active: true, permissions: ["hr:read"] };
const input = (code, email = code.toLowerCase() + "@example.com") => ({
  code, email, fullName: "Ana López", jobTitle: "Analista",
  department: "Operaciones", team: "Norte", startDate: "2026-01-15",
});
const ledger = () => {
  let n = 100;
  return new HrEmployeeLedger(() => "2026-10-16T16:00:00.000Z",
    () => uuid(++n), receipt => receipt.verifierToken === "test-identity-adapter");
};
function verifiedAcceptance(l, row, actor = admin()) {
  const current = l.get(actor, actor.organizationId, row.id);
  const requested = l.audit(actor, actor.organizationId, row.id)
    .find(e => e.action === "invitation_requested");
  assert.ok(requested, "Identity receipt requires an actual requested invitation");
  return l.markInvitationAccepted(actor, actor.organizationId, row.id, {
    organizationId: actor.organizationId,
    employeeId: row.id,
    identityUserId: uuid(66), identityInvitationId: uuid(901),
    requestId: requested.data.requestId,
    expectedVersion: current.version,
    verifiedEmail: current.email,
    verifierToken: "test-identity-adapter",
  });
}
function errorCode(fn, code) {
  assert.throws(fn, err => err instanceof HrError && err.code === code);
}
test("validates identity and employee profile fields without trusting input", () => {
  const row = validateEmployee({ ...input("EMP_01", " EXAMPLE@TEST.COM "), fullName: " Ana " });
  assert.equal(row.email, "example@test.com");
  assert.equal(row.fullName, "Ana");
  for (const change of [{ code: "=HACK" }, { email: "bad" }, { jobTitle: "" },
    { startDate: "2026-02-31" }, { fullName: "N".repeat(161) }, { code: "A B" }]) {
    assert.throws(() => validateEmployee({ ...input("EMP1"), ...change }), HrError);
  }
  errorCode(() => requireHrAccess({ ...admin(), active: false }, orgA, "hr:write"), "HR_FORBIDDEN");
  errorCode(() => requireHrAccess({ ...admin(), organizationId: orgB }, orgA, "hr:write"), "HR_FORBIDDEN");
});
test("create/list/get preserve strict company isolation and deny unauthorized mutations", () => {
  const l = ledger();
  const employee = l.create(admin(), orgA, input("A1"));
  assert.equal(employee.status, "pending");
  assert.equal(l.list(admin(), orgA).length, 1);
  assert.equal(l.list(admin(orgB), orgB).length, 0);
  errorCode(() => l.get(admin(orgB), orgB, employee.id), "HR_NOT_FOUND");
  errorCode(() => l.patch(blocked, orgA, employee.id, 1, { jobTitle: "Líder" }), "HR_FORBIDDEN");
  errorCode(() => l.terminate(blocked, orgA, employee.id, 1, "other", "2026-10-16"), "HR_FORBIDDEN");
  errorCode(() => l.create({ ...admin(), active: false }, orgA, input("A2")), "HR_FORBIDDEN");
  l.create(admin(orgB), orgB, input("A1"));
  assert.equal(l.list(admin(), orgA).length, 1);
});
test("duplicate codes and emails cannot be reused in the same company, even across status", () => {
  const l = ledger();
  l.create(admin(), orgA, input("HR11"));
  errorCode(() => l.create(admin(), orgA, input("hr11", "unique@example.com")), "HR_DUPLICATE_EMPLOYEE");
  errorCode(() => l.create(admin(), orgA, input("NEW", "HR11@example.com")), "HR_DUPLICATE_EMPLOYEE");
  assert.equal(l.list(admin(), orgA).length, 1);
});
test("changes enforce optimistic versions and produce PII-minimized audit movements", () => {
  const l = ledger(), e = l.create(admin(), orgA, input("E1"));
  const edited = l.patch(admin(), orgA, e.id, 1, { jobTitle: "Supervisor", department: "Ventas" });
  assert.equal(edited.version, 2);
  assert.equal(edited.jobTitle, "Supervisor");
  errorCode(() => l.patch(admin(), orgA, e.id, 1, { jobTitle: "Director" }), "HR_VERSION_CONFLICT");
  errorCode(() => l.patch(admin(), orgA, e.id, 2, { organizationId: orgB }), "HR_INVALID_FIELD");
  assert.equal(l.audit(admin(), orgA, e.id).length, 2);
  assert.deepEqual(l.audit(admin(), orgA, e.id)[1].data.fields.sort(), ["department", "jobTitle"]);
  assert.ok(!JSON.stringify(l.audit(admin(), orgA)).includes("Ana López"));
  assert.equal(l.get(admin(), orgA, e.id).jobTitle, "Supervisor");
});
test("CSV preview detects duplicates, invalid dates and malformed records without writing", () => {
  const csv = HR_CSV_TEMPLATE + [
    "A01,Ana López,ana@example.com,Analista,RRHH,Norte,2026-03-01",
    "A02,Pedro,pedro@example.com,Analista,RRHH,Sur,2026-03-02",
    "a01,Camila,other@example.com,Analista,RRHH,Sur,2026-03-03",
    "A03,Luis,pedro@example.com,Analista,RRHH,Sur,2026-03-04",
    "A04,Ada,ada@example.com,Analista,RRHH,Sur,2026-02-31",
  ].join("\r\n");
  const preview = previewEmployeeCsv(csv);
  assert.equal(preview.valid.length, 2);
  assert.deepEqual(preview.errors.map(e => e.row), [4, 5, 6]);
  assert.ok(preview.errors.some(e => e.code === "HR_DUPLICATE_EMPLOYEE"));
  const l = ledger();
  errorCode(() => l.importCsv(admin(), orgA, csv), "HR_IMPORT_REQUIRES_CORRECTION");
  assert.equal(l.list(admin(), orgA).length, 0);
});
test("CSV escaped commas, quotes and multiline values parse without row corruption", () => {
  const text = "\uFEFF" + HR_CSV_TEMPLATE + 'R1,"Ana, ""López""",ana@example.com,"Especialista",Operaciones,Norte,2026-02-01\r\n';
  const preview = previewEmployeeCsv(text);
  assert.equal(preview.errors.length, 0);
  assert.equal(preview.valid[0].fullName, 'Ana, "López"');
  // Newlines within a quoted name are correctly parsed, then rejected as unsafe profile data.
  const multiline = previewEmployeeCsv(HR_CSV_TEMPLATE + 'R1,"Ana\nLopez",ana@example.com,Analista,Ops,Norte,2026-02-01');
  assert.equal(multiline.errors[0].code, "HR_INVALID_NAME");
  errorCode(() => previewEmployeeCsv("name,email\nx,y"), "HR_CSV_INVALID_HEADER");
  errorCode(() => previewEmployeeCsv(HR_CSV_TEMPLATE + 'R1,"unfinished'), "HR_CSV_MALFORMED");
  errorCode(() => previewEmployeeCsv(HR_CSV_TEMPLATE + "A," + "x".repeat(2 * 1024 * 1024)), "HR_CSV_TOO_LARGE_OR_INVALID");
});
test("import preflight is atomic and all new records remain invitation-prepared", () => {
  const l = ledger();
  const result = l.importCsv(admin(), orgA, HR_CSV_TEMPLATE +
    "A1,Ana,ana@example.com,Analista,Ops,Norte,2026-02-01\r\n" +
    "A2,Pedro,pedro@example.com,Gerente,Ops,Sur,2026-02-01\r\n");
  assert.equal(result.created.length, 2);
  assert.ok(result.created.every(e => e.status === "pending" && e.invitationStatus === "prepared"));
  errorCode(() => l.importCsv(admin(), orgA, HR_CSV_TEMPLATE +
    "A3,María,maria@example.com,Analista,Ops,Norte,2026-02-01\r\n" +
    "A2,Pedro,pedro@example.com,Gerente,Ops,Sur,2026-02-01\r\n"), "HR_IMPORT_REQUIRES_CORRECTION");
  assert.equal(l.list(admin(), orgA).length, 2);
});
test("batch invitation intents are all-or-nothing and never claim email delivery", () => {
  const l = ledger(), a = l.create(admin(), orgA, input("I1")), b = l.create(admin(), orgA, input("I2"));
  errorCode(() => l.requestInvitations(admin(), orgA, [a.id, uuid(999)]), "HR_NOT_FOUND");
  assert.equal(l.get(admin(), orgA, a.id).invitationStatus, "prepared");
  errorCode(() => l.requestInvitations(admin(), orgA, [a.id, a.id]), "HR_INVITATION_BATCH_INVALID");
  const requests = l.requestInvitations(admin(), orgA, [a.id, b.id]);
  assert.equal(requests.length, 2);
  assert.ok(requests.every(r => !!r.requestId));
  for (const request of requests) {
    const audit = l.audit(admin(), orgA, request.employeeId)
      .find(event => event.action === "invitation_requested");
    assert.ok(audit);
    assert.equal(audit.data.requestId, request.requestId);
    assert.notEqual(audit.id, request.requestId,
      "SQL and in-memory adapters use invitation intent ID, not audit event ID");
  }
  assert.equal(l.get(admin(), orgA, b.id).invitationStatus, "requested");
  errorCode(() => l.activate(admin(), orgA, a.id, 2), "HR_NOT_READY_FOR_ACTIVATION");
  errorCode(() => l.requestInvitations(admin(), orgA, [a.id]), "HR_INVITATION_STATE");
  const accepted = verifiedAcceptance(l, a);
  assert.equal(l.activate(admin(), orgA, a.id, accepted.version).status, "active");
});
test("termination preserves history and schedules license release only at renewal, without charging", () => {
  const l = ledger(), row = l.create(admin(), orgA, input("TERM1"));
  l.requestInvitations(admin(), orgA, [row.id]);
  const accepted = verifiedAcceptance(l, row);
  const active = l.activate(admin(), orgA, row.id, accepted.version);
  errorCode(() => l.terminate(admin(), orgA, row.id, active.version, "other", "2025-12-31"), "HR_TERMINATION_BEFORE_HIRE");
  errorCode(() => l.terminate(admin(), orgA, row.id, active.version - 1, "other", "2026-10-16"), "HR_VERSION_CONFLICT");
  const ended = l.terminate(admin(), orgA, row.id, active.version, "voluntary_resignation", "2026-10-16");
  assert.equal(ended.status, "inactive");
  assert.equal(ended.terminationReason, "voluntary_resignation");
  assert.equal(ended.licenseReleaseOnRenewal, true);
  assert.equal(l.licenseEvents(admin(), orgA)[0].event, "release_at_renewal");
  errorCode(() => l.terminate(admin(), orgA, row.id, ended.version, "other", "2026-10-16"), "HR_TERMINATION_INVALID");
  errorCode(() => l.patch(admin(), orgA, row.id, ended.version, { jobTitle: "new" }), "HR_INACTIVE_EMPLOYEE");
  const revived = l.reactivate(admin(), orgA, row.id, ended.version);
  assert.equal(revived.status, "active");
  assert.equal(revived.licenseReleaseOnRenewal, false);
  assert.deepEqual(l.licenseEvents(admin(), orgA).map(e => e.event), ["release_at_renewal", "cancel_release"]);
  assert.deepEqual(l.audit(admin(), orgA, row.id).map(e => e.action),
    ["created", "invitation_requested", "updated", "activated", "terminated", "reactivated"]);
});
test("counts and movement reports never mix organizations", () => {
  const l = ledger();
  l.create(admin(), orgA, input("A1"));
  l.create(admin(orgB), orgB, input("B1"));
  assert.deepEqual(l.report(admin(), orgA), { total: 1, pending: 1, active: 0, inactive: 0, movements: { created: 1 } });
  assert.equal(l.audit(admin(), orgA).length, 1);
  assert.equal(l.licenseEvents(admin(orgB), orgB).length, 0);
});
test("CSV hard import cap is exported for server adapters", () => {
  assert.equal(HR_MAX_IMPORT_ROWS, 2000);
});

test("bulk import rolls back all employee records and history on a mid-batch ID collision", () => {
  const keys = [uuid(1001), uuid(1002), uuid(1001)];
  let cursor = 0;
  const l = new HrEmployeeLedger(() => "2026-10-16T16:00:00Z", () => keys[cursor++]);
  const rows = HR_CSV_TEMPLATE +
    "B1,Ana,ana@example.com,Analista,Ops,Norte,2026-02-01\r\n" +
    "B2,Pedro,pedro@example.com,Analista,Ops,Sur,2026-02-01\r\n";
  errorCode(() => l.importCsv(admin(), orgA, rows), "HR_ID_COLLISION");
  assert.equal(l.list(admin(), orgA).length, 0);
  assert.equal(l.audit(admin(), orgA).length, 0);
});
test("individual create cannot persist an employee if audit ID allocation fails", () => {
  const keys = [uuid(1101), "not-a-uuid"];
  let cursor = 0;
  const l = new HrEmployeeLedger(() => "2026-10-16T16:00:00Z", () => keys[cursor++]);
  errorCode(() => l.create(admin(), orgA, input("B3")), "HR_ID_COLLISION");
  assert.equal(l.list(admin(), orgA).length, 0);
  assert.equal(l.audit(admin(), orgA).length, 0);
});
test("bulk import rolls back earlier records when a later audit ID generator throws", () => {
  let call = 0;
  const l = new HrEmployeeLedger(() => "2026-10-16T16:00:00Z", () => {
    if (++call === 4) throw Error("SIMULATED_GENERATOR_DOWN");
    return uuid(1200+call);
  });
  const rows = HR_CSV_TEMPLATE +
    "B4,Alex,alex@example.com,Analista,Ops,Norte,2026-02-01\r\n" +
    "B5,Luisa,luisa@example.com,Analista,Ops,Sur,2026-02-01\r\n";
  assert.throws(() => l.importCsv(admin(), orgA, rows), /SIMULATED_GENERATOR_DOWN/);
  assert.equal(l.list(admin(), orgA).length, 0);
  assert.equal(l.audit(admin(), orgA).length, 0);
});



test("HR cannot fabricate acceptance without verified Identity receipt", () => {
  const l = ledger();
  const row = l.create(admin(), orgA, input("ID1"));
  const requests = l.requestInvitations(admin(), orgA, [row.id]);
  assert.equal(requests.length, 1);
  errorCode(() => l.markInvitationAccepted(admin(), orgA, row.id), "HR_IDENTITY_PROOF_REQUIRED");
  const current = l.get(admin(), orgA, row.id);
  const receipt = {
    organizationId: orgA, employeeId: row.id, identityUserId: uuid(66), identityInvitationId: uuid(901),
    requestId: requests[0].requestId, expectedVersion: current.version,
    verifiedEmail: current.email, verifierToken: "test-identity-adapter",
  };
  for (const invalid of [
    { ...receipt, organizationId: orgB },
    { ...receipt, requestId: uuid(999) },
    { ...receipt, verifiedEmail: "other@example.com" },
    { ...receipt, expectedVersion: current.version - 1 },
    { ...receipt, identityUserId: "invalid-id" },
    { ...receipt, identityInvitationId: "invalid-id" },
    { ...receipt, verifierToken: "forged" },
  ]) errorCode(() => l.markInvitationAccepted(admin(), orgA, row.id, invalid), "HR_IDENTITY_PROOF_REQUIRED");
  const accepted = l.markInvitationAccepted(admin(), orgA, row.id, receipt);
  assert.equal(accepted.invitationStatus, "accepted");
  errorCode(() => l.markInvitationAccepted(admin(), orgA, row.id, receipt), "HR_INVITATION_STATE");
});
test("identity acceptance verifier defaults to deny without a configured trusted adapter", () => {
  let n = 500;
  const l = new HrEmployeeLedger(() => "2026-10-16T16:00:00Z", () => uuid(++n));
  const row = l.create(admin(), orgA, input("ID2"));
  const request = l.requestInvitations(admin(), orgA, [row.id])[0];
  const proof = { organizationId: orgA, employeeId: row.id, identityUserId: uuid(70), identityInvitationId: uuid(901),
    requestId: request.requestId, expectedVersion: 2, verifiedEmail: row.email,
    verifierToken: "any-untrusted-string" };
  errorCode(() => l.markInvitationAccepted(admin(), orgA, row.id, proof), "HR_IDENTITY_PROOF_REQUIRED");
  assert.equal(l.get(admin(), orgA, row.id).invitationStatus, "requested");
});

test("an audit ID failure rolls back a job-title movement and version increment", () => {
  let n = 0;
  const l = new HrEmployeeLedger(() => "2026-10-16T16:00:00Z", () => {
    if (++n === 3) throw Error("AUDIT_ID_UNAVAILABLE");
    return uuid(3000+n);
  });
  const e = l.create(admin(), orgA, input("AUD1"));
  assert.throws(() => l.patch(admin(), orgA, e.id, 1, { jobTitle: "Gerente" }), /AUDIT_ID_UNAVAILABLE/);
  assert.equal(l.get(admin(), orgA, e.id).jobTitle, "Analista");
  assert.equal(l.get(admin(), orgA, e.id).version, 1);
  assert.deepEqual(l.audit(admin(), orgA, e.id).map(x => x.action), ["created"]);
});
test("invitation batch is atomic even if the second audit ID allocation fails", () => {
  let n = 0;
  const l = new HrEmployeeLedger(() => "2026-10-16T16:00:00Z", () => {
    if (++n === 8) throw Error("SECOND_INVITATION_ID_UNAVAILABLE");
    return uuid(3200+n);
  });
  const first = l.create(admin(), orgA, input("BT1"));
  const second = l.create(admin(), orgA, input("BT2"));
  assert.throws(() => l.requestInvitations(admin(), orgA, [first.id, second.id]), /SECOND_INVITATION_ID_UNAVAILABLE/);
  assert.equal(l.get(admin(), orgA, first.id).invitationStatus, "prepared");
  assert.equal(l.get(admin(), orgA, second.id).invitationStatus, "prepared");
  assert.equal(l.get(admin(), orgA, first.id).version, 1);
  assert.equal(l.audit(admin(), orgA).length, 2);
});
test("failed renewal-license event registration rolls back termination and audit together", () => {
  let n = 0;
  const l = new HrEmployeeLedger(() => "2026-10-16T16:00:00Z", () => {
    if (++n === 8) throw Error("LICENSE_EVENT_UNAVAILABLE");
    return uuid(3400+n);
  }, receipt => receipt.verifierToken === "test-identity-adapter");
  const e = l.create(admin(), orgA, input("LIC1"));
  l.requestInvitations(admin(), orgA, [e.id]);
  const accepted = verifiedAcceptance(l, e);
  const active = l.activate(admin(), orgA, e.id, accepted.version);
  assert.throws(() => l.terminate(admin(), orgA, e.id, active.version,
    "voluntary_resignation", "2026-10-16"), /LICENSE_EVENT_UNAVAILABLE/);
  const persisted = l.get(admin(), orgA, e.id);
  assert.equal(persisted.status, "active");
  assert.equal(persisted.licenseReleaseOnRenewal, false);
  assert.equal(persisted.version, active.version);
  assert.deepEqual(l.licenseEvents(admin(), orgA), []);
  assert.ok(!l.audit(admin(), orgA).some(x => x.action === "terminated"));
});
test("empty HR CSV import does not falsely report created employee success", () => {
  const l = ledger();
  errorCode(() => l.importCsv(admin(), orgA, HR_CSV_TEMPLATE), "HR_IMPORT_EMPTY");
  assert.deepEqual(l.list(admin(), orgA), []);
});


test("employee email is locked once Identity invitation is requested", () => {
  const l = ledger();
  const e = l.create(admin(), orgA, input("EMAIL1"));
  const initial = l.patch(admin(), orgA, e.id, e.version, { email: "new@example.com" });
  assert.equal(initial.email, "new@example.com");
  l.requestInvitations(admin(), orgA, [e.id]);
  const requested = l.get(admin(), orgA, e.id);
  errorCode(() => l.patch(admin(), orgA, e.id, requested.version,
    { email: "third@example.com" }), "HR_IDENTITY_EMAIL_LOCKED");
  assert.equal(l.get(admin(), orgA, e.id).email, "new@example.com");
  const title = l.patch(admin(), orgA, e.id, requested.version, { jobTitle: "Supervisor" });
  assert.equal(title.jobTitle, "Supervisor");
  const accepted = verifiedAcceptance(l, e);
  errorCode(() => l.patch(admin(), orgA, e.id, accepted.version,
    { email: "fourth@example.com" }), "HR_IDENTITY_EMAIL_LOCKED");
});

test("invitation acknowledgment never accepts the audit event ID as the intention ID", () => {
  const l = ledger();
  const employee = l.create(admin(), orgA, input("ACK01"));
  const request = l.requestInvitations(admin(), orgA, [employee.id])[0];
  const event = l.audit(admin(), orgA, employee.id)
    .find(item => item.action === "invitation_requested");
  assert.ok(event);
  assert.notEqual(request.requestId, event.id);
  const current = l.get(admin(), orgA, employee.id);
  const proof = {
    organizationId: orgA, employeeId: employee.id, identityUserId: uuid(70), identityInvitationId: uuid(901),
    requestId: event.id, verifiedEmail: employee.email,
    expectedVersion: current.version, verifierToken: "test-identity-adapter",
  };
  errorCode(() => l.markInvitationAccepted(admin(), orgA, employee.id, proof),
    "HR_IDENTITY_PROOF_REQUIRED");
  const verified = l.markInvitationAccepted(admin(), orgA, employee.id, {
    ...proof, requestId: request.requestId,
  });
  assert.equal(verified.invitationStatus, "accepted");
});


test("invitation intent ID collision with the just-created audit event is rejected atomically", () => {
  const sequence = [uuid(1701), uuid(1702), uuid(1703), uuid(1703)];
  let n=0;
  const l=new HrEmployeeLedger(
    ()=>"2026-10-16T16:00:00Z",()=>sequence[n++],
  );
  const e=l.create(admin(),orgA,input("COLLIDE1"));
  errorCode(()=>l.requestInvitations(admin(),orgA,[e.id]),"HR_ID_COLLISION");
  assert.equal(l.get(admin(),orgA,e.id).invitationStatus,"prepared");
  assert.equal(l.get(admin(),orgA,e.id).version,1);
  assert.equal(l.audit(admin(),orgA,e.id).length,1);
});
