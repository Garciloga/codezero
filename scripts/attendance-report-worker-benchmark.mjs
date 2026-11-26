import assert from "node:assert/strict";
import { performance } from "node:perf_hooks";
import { attendanceExportDigest } from "../lib/time-tracking/enterprise-export.mjs";
import { exportAttendanceSnapshot } from "../lib/time-tracking/attendance-snapshot-export.mjs";

const template = {
  employeeName:"Personal sintético",employeeNumber:"00000",workDate:"2026-11-01",
  effectiveStart:"2026-11-01T14:00:00Z",effectiveEnd:"2026-11-01T22:00:00Z",
  workedMinutes:480,regularMinutes:480,overtimeMinutes:0,cardStatus:"APPROVED",
  scheduledBranch:"Matriz",department:"Operaciones",entryPresence:"VERIFIED",verifiedBranch:"Matriz",
  entryCapturedAt:"2026-11-01T14:00:00Z",entryReceivedAt:"2026-11-01T14:00:01Z",entryTimezone:"America/Mexico_City",
  exitCapturedAt:"2026-11-01T22:00:00Z",exitReceivedAt:"2026-11-01T22:00:01Z",exitTimezone:"America/Mexico_City",
};

for (const employees of [800,1000,2000,5000,10000]) {
  const expectedRows=employees*30;
  const started=performance.now();
  const cpuStarted=process.cpuUsage();
  const intervals=[];
  let partStarted=started;
  let manifestWritten=false;
  let parts=0;
  const {manifest,manifestSha256}=await exportAttendanceSnapshot({
    format:"xlsx",expectedRows,
    async readPage(after,limit) {
      partStarted=performance.now();
      return Array.from({length:Math.min(limit,expectedRows-after)},(_,index)=>{
        const ordinal=after+index+1;
        const employee=(ordinal-1)%employees+1;
        const day=String(Math.floor((ordinal-1)/employees)+1).padStart(2,"0");
        return {ordinal,row_data:{...template,employeeNumber:String(employee).padStart(5,"0"),workDate:"2026-11-"+day}};
      });
    },
    store:{async putVerified(name,bytes,_contentType,digest) {
      assert.equal(manifestWritten,false);
      assert.equal(attendanceExportDigest(bytes),digest);
      if (name==="manifest.json") manifestWritten=true;
      else {
        parts++;
        intervals.push(performance.now()-partStarted);
      }
    }},
  });
  assert.equal(manifestWritten,true);
  assert.equal(manifest.rowCount,expectedRows);
  assert.equal(manifest.parts.length,parts);
  intervals.sort((a,b)=>a-b);
  const percentile=p=>Math.round(intervals[Math.ceil(intervals.length*p)-1]);
  const cpu=process.cpuUsage(cpuStarted);
  console.log(JSON.stringify({employees,expectedRows,parts,bytes:manifest.totalBytes,manifestSha256,
    wallMs:Math.round(performance.now()-started),p50:percentile(.5),p95:percentile(.95),p99:percentile(.99),
    cpuMs:Math.round((cpu.user+cpu.system)/1000),peakRssKiB:process.resourceUsage().maxRSS}));
}
