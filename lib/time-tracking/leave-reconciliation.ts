/**
 * Time Off × attendance evidence, with no payroll writes.
 * All windows are half-open UTC intervals. Combining sessions as a union
 * avoids treating overlapping sessions as two independently payable shifts.
 */
export type ShiftReconciliationInterval={startUtc:string;endUtc:string};
export type ShiftReconciliationSession={
 id:string;clockInUtc:string|null;clockOutUtc:string|null;state:string
};
export type ShiftReconciliation={
 status:"PENDING"|"COMPLETE"|"NEEDS_REVIEW";
 scheduledMinutes:number;
 approvedLeaveMinutes:number;
 expectedWorkingMinutes:number;
 evidencedWorkingMinutes:number;
 uncoveredMinutes:number;
 uncoveredWindows:ShiftReconciliationInterval[];
 leaveWorkConflicts:ShiftReconciliationInterval[];
 reasons:string[];
 sessionCount:number;
};

type Span={start:number;end:number};
const MIN=60000;
const min=(x:number)=>Math.round(x/MIN);
function asSpan(x:ShiftReconciliationInterval):Span{
 const start=Date.parse(x.startUtc),end=Date.parse(x.endUtc);
 if(!Number.isFinite(start)||!Number.isFinite(end)||end<=start)throw new Error("INVALID_INTERVAL");
 if(start%MIN!==0||end%MIN!==0)throw new Error("INTERVAL_MUST_BE_MINUTE_ALIGNED");
 return {start,end};
}
function normalized(spans:Span[]):Span[]{
 const out:Span[]=[];
 for(const s of [...spans].sort((a,b)=>a.start-b.start||a.end-b.end)){
  const last=out[out.length-1];
  if(last&&s.start<=last.end)last.end=Math.max(last.end,s.end);
  else out.push({...s});
 }
 return out;
}
function intersect(a:Span,b:Span):Span|null{
 const start=Math.max(a.start,b.start),end=Math.min(a.end,b.end);
 return end>start?{start,end}:null;
}
function subtract(a:Span[],b:Span[]):Span[]{
 const exclusions=normalized(b);
 const out:Span[]=[];
 for(const s of normalized(a)){
  let cursor=s.start;
  for(const x of exclusions){
   if(x.end<=cursor)continue;
   if(x.start>=s.end)break;
   if(x.start>cursor)out.push({start:cursor,end:Math.min(x.start,s.end)});
   cursor=Math.min(s.end,Math.max(cursor,x.end));
   if(cursor>=s.end)break;
  }
  if(cursor<s.end)out.push({start:cursor,end:s.end});
 }
 return out;
}
const total=(spans:Span[])=>spans.reduce((sum,s)=>sum+min(s.end-s.start),0);
const asPublic=(s:Span)=>({startUtc:new Date(s.start).toISOString(),endUtc:new Date(s.end).toISOString()});
export function reconcileScheduledShift(input:{
 shift:ShiftReconciliationInterval & {expectedBreakMinutes:number};
 approvedLeaves:ShiftReconciliationInterval[];
 sessions:ShiftReconciliationSession[];
 nowUtc:string;
}):ShiftReconciliation{
 const shift=asSpan(input.shift);
 const now=Date.parse(input.nowUtc);
 if(!Number.isFinite(now))throw new Error("INVALID_RECONCILIATION_INSTANT");
 if(input.shift.expectedBreakMinutes<0||!Number.isInteger(input.shift.expectedBreakMinutes))
  throw new Error("INVALID_EXPECTED_BREAK");
 const leave=normalized(input.approvedLeaves.map(asSpan).map(x=>intersect(x,shift)).filter((x):x is Span=>!!x));
 const expected=subtract([shift],leave);
 const work:Span[]=[];
 const reasons:string[]=[];
 let open=false;
 for(const row of input.sessions){
  if(!row.clockInUtc){reasons.push("SESSION_WITHOUT_CLOCK_IN");continue;}
  const start=Date.parse(row.clockInUtc);
  const end=row.clockOutUtc?Date.parse(row.clockOutUtc):Math.max(start,now);
  if(!Number.isFinite(start)||!Number.isFinite(end)||end<start)throw new Error("INVALID_SESSION_TIMES");
  if(!row.clockOutUtc)open=true;
  const inShift=intersect({start,end},shift);
  if(inShift)work.push(inShift);
 }
 const mergedWork=normalized(work);
 const rawMinutes=total(work),uniqueMinutes=total(mergedWork);
 if(rawMinutes>uniqueMinutes)reasons.push("OVERLAPPING_WORK_SESSIONS");
 const leaveConflicts=normalized(work.flatMap(w=>leave.map(l=>intersect(w,l)).filter((x):x is Span=>!!x)));
 if(leaveConflicts.length)reasons.push("WORK_DURING_APPROVED_LEAVE");
 if(input.shift.expectedBreakMinutes>0)reasons.push("BREAK_POSITION_UNVERIFIED");
 const verifiedWork=subtract(mergedWork,leave);
 const missing=subtract(expected,verifiedWork);
 const finished=now>=shift.end&&!open;
 if(finished&&missing.length)reasons.push("UNCOVERED_SCHEDULED_WORK");
 if(open&&now>=shift.end)reasons.push("OPEN_SESSION_AFTER_SHIFT_END");
 const status=reasons.length?"NEEDS_REVIEW":!finished?"PENDING":"COMPLETE";
 return {
  status,scheduledMinutes:total([shift]),approvedLeaveMinutes:total(leave),
  expectedWorkingMinutes:total(expected),evidencedWorkingMinutes:total(verifiedWork),
  uncoveredMinutes:finished?total(missing):0,
  uncoveredWindows:finished?missing.map(asPublic):[],
  leaveWorkConflicts:leaveConflicts.map(asPublic),
  reasons:[...new Set(reasons)],sessionCount:input.sessions.length
 };
}
