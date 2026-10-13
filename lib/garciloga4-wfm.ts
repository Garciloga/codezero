/** Deterministic synthetic queue replay for Garciloga 4.0 Workforce Lab.
 * Does not predict contractual SLA or represent actual employee performance.
 * No network, personal, billing or customer data.
 */
export type WfmInterval = {
  label:string; minutes:number; incomingContacts:number; scheduledAgents:number;
  shrinkage:number; averageHandleMinutes:number; occupancyCeiling:number;
  agentCostPerInterval:number;
};
export type WfmIntervalResult = {
  label:string; incomingContacts:number; completedContacts:number;
  outstandingContacts:number; backlogAtEnd:number; peakBacklog:number;
  availableWorkMinutes:number; usedWorkMinutes:number; occupancy:number;
  estimatedCost:number; waitingContactMinutes:number; estimateOnly:true;
};
export type WfmReplay = {
  intervals:WfmIntervalResult[]; finalBacklog:number; completedContacts:number;
  totalContacts:number; totalCost:number; waitingContactMinutes:number;
  model:"minute-step-fluid-queue-v1"; slaGuarantee:false;
};
/** Incrementally advances queue: partial agent-minutes roll forward, never generating a completion for free. */
export function simulateWfmQueue(plan:readonly WfmInterval[],initialBacklog=0):WfmReplay {
 if(!Array.isArray(plan)||plan.length===0||plan.length>96
   ||!Number.isInteger(initialBacklog)||initialBacklog<0||initialBacklog>100000)throw Error("WFM_INVALID_PLAN");
 let backlog=initialBacklog,carryWork=0,completed=0,totalCost=0,waiting=0,total=initialBacklog;
 const intervals:WfmIntervalResult[]=[];
 for(const period of plan){
  const {minutes,incomingContacts,scheduledAgents,shrinkage,averageHandleMinutes,occupancyCeiling,agentCostPerInterval}=period;
  if(typeof period.label!=="string"||period.label.length<1||period.label.length>80
    ||!Number.isInteger(minutes)||minutes<1||minutes>1440
    ||!Number.isInteger(incomingContacts)||incomingContacts<0||incomingContacts>100000
    ||!Number.isInteger(scheduledAgents)||scheduledAgents<0||scheduledAgents>10000
    ||!Number.isFinite(shrinkage)||shrinkage<0||shrinkage>=1
    ||!Number.isFinite(averageHandleMinutes)||averageHandleMinutes<=0||averageHandleMinutes>10000
    ||!Number.isFinite(occupancyCeiling)||occupancyCeiling<=0||occupancyCeiling>0.9
    ||!Number.isFinite(agentCostPerInterval)||agentCostPerInterval<0||agentCostPerInterval>1e9)
    throw Error("WFM_INVALID_INTERVAL");
  const availableWorkMinutes=minutes*scheduledAgents*(1-shrinkage)*occupancyCeiling;
  const perMinute=availableWorkMinutes/minutes;
  let done=0,usedWorkMinutes=0,peak=backlog,waitHere=0,prevAdded=0;
  for(let minute=1;minute<=minutes;minute++){
    const added=Math.floor(incomingContacts*minute/minutes)-prevAdded;
    prevAdded+=added;backlog+=added;peak=Math.max(peak,backlog);
    let potential=perMinute + carryWork;
    // If nobody waits, no service credit survives an idle minute.
    if(backlog===0){carryWork=0;continue;}
    const canComplete=Math.min(backlog,Math.floor((potential+1e-10)/averageHandleMinutes));
    done+=canComplete;backlog-=canComplete;
    usedWorkMinutes+=canComplete*averageHandleMinutes;
    carryWork=backlog===0?0:Math.min(averageHandleMinutes-1e-8,Math.max(0,potential-canComplete*averageHandleMinutes));
    waitHere+=backlog;
  }
  const estimatedCost=scheduledAgents*agentCostPerInterval;
  totalCost+=estimatedCost;total+=incomingContacts;completed+=done;waiting+=waitHere;
  intervals.push({
   label:period.label,incomingContacts,completedContacts:done,
   outstandingContacts:backlog,backlogAtEnd:backlog,peakBacklog:peak,
   availableWorkMinutes,usedWorkMinutes,
   occupancy:availableWorkMinutes===0?0:Math.min(1,usedWorkMinutes/availableWorkMinutes),
   estimatedCost,waitingContactMinutes:waitHere,estimateOnly:true,
  });
 }
 if(completed+backlog!==total)throw Error("WFM_QUEUE_ACCOUNTING_ERROR");
 return {intervals,finalBacklog:backlog,completedContacts:completed,totalContacts:total,
  totalCost,waitingContactMinutes:waiting,model:"minute-step-fluid-queue-v1",slaGuarantee:false};
}
/** Turn a trusted cross-course contact forecast into deterministic interval arrivals. */
export function evenlyDistributeContacts(total:number,intervals:number):number[]{
 if(!Number.isInteger(total)||total<0||total>1000000||!Number.isInteger(intervals)||intervals<=0||intervals>96)throw Error("WFM_INVALID_DISTRIBUTION");
 return Array.from({length:intervals},(_,i)=>Math.floor(total*(i+1)/intervals)-Math.floor(total*i/intervals));
}
