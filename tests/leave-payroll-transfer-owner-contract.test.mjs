import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const sourceFile=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");
const sql=sourceFile("supabase/migrations/20261109093900_leave_pto_document_transfer_owner_attestation.sql");
const get=sourceFile("app/api/v1/leave/payroll/packets/[id]/transfer/route.ts");
const attest=sourceFile("app/api/v1/leave/payroll/packets/[id]/transfer/attest/route.ts");
const ui=sourceFile("app/asistencia/ausencias/payroll-transfer.tsx");
const parent=sourceFile("app/asistencia/ausencias/payroll-packets.tsx");
test("owner-only attestation blocks mapping authors and writes immutable SHA-256 snapshot",()=>{
 assert.match(sql,/role='owner'/);
 assert.match(sql,/LEAVE_TRANSFER_INDEPENDENT_OWNER_REQUIRED/);
 assert.match(sql,/LEAVE_TRANSFER_ALREADY_ATTESTED/);
 assert.match(sql,/leave_transfer_attestation_immutable/);
 assert.match(sql,/sha256\(convert_to\(source::text,'UTF8'\)\)/);
});
test("attested handoff remains nonmonetary and cannot auto-export or pay",()=>{
 assert.match(sql,/payrollAuthorized',false/);
 assert.match(sql,/exportAuthorized',false/);
 assert.match(sql,/transferExecuted',false/);
 assert.doesNotMatch(sql,/insert into public\.tt_payroll_exports|update public\.tt_payroll_periods/i);
 assert.match(get,/need:"admin"/);
 assert.match(attest,/need:"admin"/);
});
test("owner sees stale state instead of a document whose original changed",()=>{
 assert.match(sql,/STALE_OR_UNVERIFIED/);
 assert.match(sql,/leave_transfer_source_snapshot/);
 assert.match(sql,/source is distinct from att.snapshot/);
});
test("UI explicitly requires owner and never implies payment",()=>{
 assert.match(ui,/Sólo la cuenta propietaria/);
 assert.match(ui,/No se exportó información ni se autorizó ningún pago/);
 assert.match(parent,/LeavePayrollTransfer/);
});
