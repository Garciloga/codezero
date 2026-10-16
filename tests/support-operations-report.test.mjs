import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {buildSupportEscalations,summarizeSupportTickets} from '../lib/support-operations-report.mjs';
const at='2026-10-16T12:00:00.000Z';
const item=(id,props={})=>({id,status:'open',priority:'normal',assigned_to:'agent-1',affected_module:'web',
  created_at:'2026-10-16T08:00:00.000Z',first_response_due_at:'2026-10-16T11:00:00.000Z',
  resolution_due_at:'2026-10-16T13:00:00.000Z',first_response_at:null,resolved_at:null,...props});

test('overdue response and near resolution emit deterministic, PII-free candidates',()=>{
 const ticket=item(8,{priority:'urgent',assigned_to:null});
 const result=buildSupportEscalations([ticket],at);
 assert.deepEqual(result.map(x=>x.kind),['response_overdue','urgent_unassigned','resolution_at_risk']);
 assert.equal(result[0].hoursPastDue,1);
 assert.deepEqual(buildSupportEscalations([ticket],at),result);
 assert.ok(result.every(x=>!JSON.stringify(x).includes('agent-1')));
});
test('response, resolution and terminal cases do not create false overdue alerts',()=>{
 const rows=[item(1,{first_response_at:'2026-10-16T10:00:00.000Z',resolved_at:'2026-10-16T11:00:00.000Z',status:'resolved'}),
  item(2,{status:'closed',priority:'urgent',assigned_to:null}),
  item(3,{first_response_at:'2026-10-16T11:30:00.000Z',resolution_due_at:'2026-10-16T17:00:00.000Z'})];
 assert.deepEqual(buildSupportEscalations(rows,at),[]);
});
test('SLA boundary is strict, risk windows are inclusive',()=>{
 const deadline='2026-10-16T12:00:00.000Z';
 let kinds=buildSupportEscalations([item(1,{first_response_due_at:deadline,resolution_due_at:'2026-10-16T16:00:00.000Z'})],at).map(x=>x.kind);
 assert.deepEqual(kinds,['response_at_risk','resolution_at_risk']);
 kinds=buildSupportEscalations([item(1,{first_response_due_at:deadline,resolution_due_at:'2026-10-16T16:00:00.000Z'})],'2026-10-16T12:00:00.001Z').map(x=>x.kind);
 assert.deepEqual(kinds,['response_overdue','resolution_at_risk']);
});
test('accurate average durations and separate active/historical breaches',()=>{
 const rows=[item(1,{first_response_at:'2026-10-16T10:00:00.000Z',resolved_at:'2026-10-16T11:00:00.000Z',status:'resolved',priority:'high',affected_module:'android'}),
 item(2,{created_at:'2026-10-16T07:00:00.000Z',status:'closed',first_response_at:'2026-10-16T12:00:00.000Z',resolved_at:'2026-10-16T16:00:00.000Z',first_response_due_at:'2026-10-16T09:00:00.000Z',resolution_due_at:'2026-10-16T14:00:00.000Z'}),
 item(3,{assigned_to:null})];
 const r=summarizeSupportTickets(rows,at);
 assert.equal(r.sampleSize,3);assert.equal(r.active,1);assert.equal(r.unassignedActive,1);
 assert.equal(r.averageResponseHours,3.5);assert.equal(r.averageResolutionHours,6);
 assert.equal(r.responseLate,1);assert.equal(r.resolutionLate,1);
 assert.equal(r.responseOverdueOpen,1);assert.equal(r.resolutionOverdueOpen,0);
 assert.equal(r.byStatus.closed,1);assert.equal(r.byModule.android,1);
 assert.equal(r.escalationCandidates,2);
});
test('bad IDs, unknown statuses and timestamps are excluded from aggregates and candidate alerts',()=>{
 const rows=[item(1),item(-1),item(3,{status:'invalid'}),item(4,{created_at:'invalid'}),item(5,{priority:'super'})];
 const report=summarizeSupportTickets(rows,at);
 assert.equal(report.sampleSize,1);assert.equal(report.excludedRows,4);
 assert.equal(buildSupportEscalations(rows,at).length,2);
});
test('missing SLA clocks do not count as breaches or fabricate clocks',()=>{
 const r=summarizeSupportTickets([item(1,{first_response_due_at:null,resolution_due_at:null})],at);
 assert.equal(r.responseOverdueOpen,0);assert.equal(r.resolutionOverdueOpen,0);assert.equal(r.escalationCandidates,0);
 assert.equal(r.averageResponseHours,null);assert.equal(r.averageResolutionHours,null);
});
test('bad input is rejected and no mutable global state persists',()=>{
 assert.throws(()=>buildSupportEscalations([], 'invalid'),/INVALID_REPORT_TIME/);
 assert.throws(()=>summarizeSupportTickets(null,at),/INVALID_TICKETS/);
 const rows=[item(1)];const a=summarizeSupportTickets(rows,at);a.byStatus.open=999;
 assert.equal(summarizeSupportTickets(rows,at).byStatus.open,1);
});
test('report route is sandbox-only, read-only and explicitly authorizes platform staff',()=>{
 const code=readFileSync(new URL('../app/admin/support/reports/page.tsx',import.meta.url),'utf8');
 for(const pattern of [/CODEZERO_ENVIRONMENT.*sandbox/,/GARCILOGA_SUPPORT_OPERATOR_DESK.*1/,/auth\.getUser\(\)/,/requireAdmin\(user\.id\)/,/\.limit\(500\)/,/summarizeSupportTickets/,/buildSupportEscalations/]) assert.match(code,pattern);
 assert.doesNotMatch(code,/\.insert\(|\.update\(|\.delete\(|\.rpc\(/);
});
