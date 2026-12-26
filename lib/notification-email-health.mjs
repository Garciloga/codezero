/** Read-only diagnostic for sandbox email outbox; never mutates a job. */
const terminal = new Set(['delivered','bounced','complained','simulated','suppressed','dead','cancelled']);
const LEASE_MS=15*60*1000;
const parseTime=value=>typeof value==='string'&&value.length>0?Date.parse(value):NaN;
export function diagnoseNotificationEmailJob(job, now=Date.now()){
 if(!job||typeof job!=='object'||!Number.isFinite(now))return 'unknown';
 const {status,attempts}=job;
 if(!Number.isInteger(attempts)||attempts<0||attempts>5)return 'unknown';
 if(terminal.has(status))return status;
 if(status==='accepted')return 'awaiting-receipt';
 if(status==='sending'){
  const locked=parseTime(job.locked_at);
  if(!Number.isFinite(locked))return 'unknown';
  return now-locked>=LEASE_MS?'lease-expired':'processing';
 }
 if(status!=='pending')return 'unknown';
 const scheduled=parseTime(job.scheduled_for),retry=parseTime(job.next_attempt_at);
 if(!Number.isFinite(scheduled)||!Number.isFinite(retry))return 'unknown';
 const due=Math.max(scheduled,retry);
 if(due>now)return attempts===0?'scheduled':'waiting-retry';
 return now-due>=LEASE_MS?'overdue':'ready';
}
export function summarizeNotificationEmailHealth(jobs,now=Date.now()){
 const summary={overdue:0,leaseExpired:0,unknown:0};
 if(!Array.isArray(jobs))return summary;
 for(const job of jobs){
  const status=diagnoseNotificationEmailJob(job,now);
  if(status==='overdue')summary.overdue++;
  if(status==='lease-expired')summary.leaseExpired++;
  if(status==='unknown')summary.unknown++;
 }
 return summary;
}
