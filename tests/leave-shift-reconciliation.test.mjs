import test from "node:test";
import assert from "node:assert/strict";
import {reconcileScheduledShift} from "../lib/time-tracking/leave-reconciliation.ts";
const shift={
 startUtc:"2026-12-10T09:00:00Z",endUtc:"2026-12-10T17:00:00Z",expectedBreakMinutes:0
};
const leave=[{startUtc:"2026-12-10T11:00:00Z",endUtc:"2026-12-10T13:00:00Z"}];
const s=(id,inAt,outAt)=>({id,clockInUtc:"2026-12-10T"+inAt+":00Z",clockOutUtc:outAt?"2026-12-10T"+outAt+":00Z":null,state:outAt?"COMPLETED":"WORKING"});

test("split sessions 09-11 and 13-17 plus approved leave 11-13 reconcile without artificial no-show",()=>{
 const r=reconcileScheduledShift({shift,approvedLeaves:leave,nowUtc:"2026-12-10T18:00:00Z",
  sessions:[s("first","09:00","11:00"),s("second","13:00","17:00")]});
 assert.equal(r.status,"COMPLETE");
 assert.equal(r.scheduledMinutes,480);
 assert.equal(r.approvedLeaveMinutes,120);
 assert.equal(r.expectedWorkingMinutes,360);
 assert.equal(r.evidencedWorkingMinutes,360);
 assert.equal(r.uncoveredMinutes,0);
 assert.deepEqual(r.reasons,[]);
});
test("missing morning segment before leave is detected, rather than excused as late arrival",()=>{
 const r=reconcileScheduledShift({shift,approvedLeaves:leave,nowUtc:"2026-12-10T18:00:00Z",
  sessions:[s("second","13:00","17:00")]});
 assert.equal(r.status,"NEEDS_REVIEW");
 assert.equal(r.uncoveredMinutes,120);
 assert.equal(r.uncoveredWindows[0].startUtc,"2026-12-10T09:00:00.000Z");
 assert.ok(r.reasons.includes("UNCOVERED_SCHEDULED_WORK"));
});
test("reported work crossing an approved leave is counted as evidence but requires HR review",()=>{
 const r=reconcileScheduledShift({shift,approvedLeaves:leave,nowUtc:"2026-12-10T18:00:00Z",
  sessions:[s("all-day","09:00","17:00")]});
 assert.equal(r.status,"NEEDS_REVIEW");
 assert.equal(r.evidencedWorkingMinutes,360);
 assert.equal(r.leaveWorkConflicts[0].startUtc,"2026-12-10T11:00:00.000Z");
 assert.ok(r.reasons.includes("WORK_DURING_APPROVED_LEAVE"));
});
test("overlapping sessions are not doubled toward actual attendance",()=>{
 const r=reconcileScheduledShift({shift,approvedLeaves:[],nowUtc:"2026-12-10T18:00:00Z",
  sessions:[s("a","09:00","14:00"),s("b","13:00","17:00")]});
 assert.equal(r.evidencedWorkingMinutes,480);
 assert.ok(r.reasons.includes("OVERLAPPING_WORK_SESSIONS"));
});
test("no-show at partial shift remains PENDING until shift concludes",()=>{
 const r=reconcileScheduledShift({shift,approvedLeaves:leave,nowUtc:"2026-12-10T10:00:00Z",
  sessions:[]});
 assert.equal(r.status,"PENDING");
 assert.equal(r.uncoveredMinutes,0);
});
test("breaks without exact placement cannot be certified as a complete reconciliation",()=>{
 const r=reconcileScheduledShift({shift:{...shift,expectedBreakMinutes:30},
  approvedLeaves:[],nowUtc:"2026-12-10T18:00:00Z",
  sessions:[s("a","09:00","17:00")]});
 assert.equal(r.status,"NEEDS_REVIEW");
 assert.ok(r.reasons.includes("BREAK_POSITION_UNVERIFIED"));
});
test("DST elapsed duration remains precise because all windows are UTC instants",()=>{
 const r=reconcileScheduledShift({shift:{startUtc:"2026-11-01T07:00:00Z",
   endUtc:"2026-11-01T16:00:00Z",expectedBreakMinutes:0},
  approvedLeaves:[{startUtc:"2026-11-01T08:00:00Z",endUtc:"2026-11-01T10:00:00Z"}],
  sessions:[],nowUtc:"2026-11-01T17:00:00Z"});
 assert.equal(r.scheduledMinutes,540);
 assert.equal(r.approvedLeaveMinutes,120);
 assert.equal(r.uncoveredMinutes,420);
});
