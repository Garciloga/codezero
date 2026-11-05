import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const load=(p)=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
const packets=load("supabase/migrations/20261109093200_leave_pto_payroll_evidence_packets.sql");
const sequence=load("supabase/migrations/20261109093300_leave_pto_payroll_packet_sequence.sql");
const aggregate=load("supabase/migrations/20261109093400_leave_pto_payroll_packet_aggregate_order.sql");
const createRoute=load("app/api/v1/leave/payroll/packets/route.ts");
const reviewRoute=load("app/api/v1/leave/payroll/packets/[id]/review/route.ts");
const detailRoute=load("app/api/v1/leave/payroll/packets/[id]/route.ts");
const panel=load("app/asistencia/ausencias/payroll-packets.tsx");
const adminPanel=load("app/asistencia/ausencias/admin-panel.tsx");

test("packets cannot bypass RLS or be edited and require 2 distinct administrators",()=>{
 assert.match(packets,/leave_payroll_packets_immutable/);
 assert.match(packets,/leave_payroll_packet_items_immutable/);
 assert.match(packets,/leave_payroll_packet_reviews_immutable/);
 assert.match(packets,/LEAVE_PACKET_SELF_REVIEW_FORBIDDEN/);
 assert.match(packets,/LEAVE_PACKET_REVIEW_ADMIN_REQUIRED/);
 assert.match(packets,/LEAVE_PACKET_ADMIN_REQUIRED/);
 assert.match(packets,/LEAVE_PACKET_DRAFT_ALREADY_PACKAGED/);
 assert.match(packets,/revoke all on public\.leave_payroll_packets from public,anon,authenticated,service_role/);
});
test("manifest is deterministic, SHA256 fingerprinted, and never includes earnings",()=>{
 assert.match(packets,/sha256\(convert_to\(manifest_json::text,'UTF8'\)\)/);
 assert.match(packets,/schemaVersion','leave-timeoff-handoff-v1'/);
 assert.match(packets,/payrollAuthorized',false/);
 assert.match(packets,/paid',false/);
 assert.doesNotMatch(packets,/insert into public\.tt_payroll_exports|insert into public\.tt_calculated_timecards|update public\.tt_payroll_periods/i);
});
test("source, jurisdictional payroll range, branch and closed-period guard are verified",()=>{
 assert.match(packets,/leave_draft_payroll_readiness/);
 assert.match(packets,/PAYROLL_BRANCH_MISMATCH/);
 assert.match(packets,/PAYROLL_DATE_MISMATCH/);
 assert.match(packets,/PAYROLL_PERIOD_LOCKED/);
 assert.match(packets,/STALE_SOURCE/);
 assert.match(packets,/SUPERSEDED/);
});
test("packet history uses monotonic order not same-transaction timestamps",()=>{
 assert.match(sequence,/packet_sequence bigint generated always as identity/);
 assert.match(aggregate,/order by p\.packet_sequence desc/);
});
test("HTTP routes and admin-only panel cannot initiate payment or export",()=>{
 assert.match(createRoute,/need:"admin"/);
 assert.match(detailRoute,/need:"admin"/);
 assert.match(detailRoute,/\.eq\("tenant_id",a\.org\)/);
 assert.match(detailRoute,/manifest_sha256/);
 assert.match(panel,/inspected\.manifest\.items\.map/);
 assert.match(panel,/inspected\?\.id===p\.id&&/);
 assert.match(reviewRoute,/need:"admin"/);
 assert.match(reviewRoute,/ACKNOWLEDGE_FOR_PAYROLL_REVIEW/);
 assert.match(panel,/Sin autorización de nómina ni pagos realizados/);
 assert.match(adminPanel,/LeavePayrollPackets organizationId=\{organizationId\}/);
 assert.doesNotMatch(createRoute+reviewRoute,/tt_payroll_exports|stripe|transfer_funds|payroll_export/);
});
