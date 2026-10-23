import test from "node:test";import assert from "node:assert/strict";
import {evenlyDistributeContacts,simulateWfmQueue} from "../lib/garciloga4-wfm.ts";
const shift=(incomingContacts,scheduledAgents=10)=>({
 label:"09:00–09:30",minutes:30,incomingContacts,scheduledAgents,
 shrinkage:0,averageHandleMinutes:6,occupancyCeiling:0.8,agentCostPerInterval:150,
});
test("queue conservation and upper-bound occupancy hold across successive shifts",()=>{
 const plan=[shift(80,5),shift(0,20),shift(10,5)];
 const r=simulateWfmQueue(plan);
 assert.equal(r.totalContacts,90);
 assert.equal(r.completedContacts+r.finalBacklog,90);
 assert.ok(r.intervals.every(x=>x.completedContacts>=0&&x.occupancy<=1));
 assert.ok(r.intervals[0].backlogAtEnd>0);
 assert.ok(r.intervals[1].backlogAtEnd<r.intervals[0].backlogAtEnd);
 assert.equal(r.slaGuarantee,false);
 assert.equal(r.totalCost,30*150);
});
test("zero agents preserve incoming workload and never fabricate completions",()=>{
 const r=simulateWfmQueue([shift(17,0)],3);
 assert.equal(r.completedContacts,0);
 assert.equal(r.finalBacklog,20);
 assert.equal(r.totalCost,0);
 assert.equal(r.intervals[0].occupancy,0);
});
test("shrinkage increases backlog under the same volume and staffing",()=>{
 const healthy=simulateWfmQueue([shift(80,5)]);
 const absent=simulateWfmQueue([{...shift(80,5),shrinkage:.5}]);
 assert.ok(absent.finalBacklog>=healthy.finalBacklog);
 assert.ok(absent.intervals[0].availableWorkMinutes<healthy.intervals[0].availableWorkMinutes);
});
test("interval distribution preserves cross-course forecast exactly",()=>{
 const distributed=evenlyDistributeContacts(445,6);
 assert.equal(distributed.reduce((a,b)=>a+b,0),445);
 assert.ok(Math.max(...distributed)-Math.min(...distributed)<=1);
});
test("rejects impossible occupancy, negative cost, fractional staff and zero window",()=>{
 for(const invalid of [{occupancyCeiling:1},{agentCostPerInterval:-3},{scheduledAgents:1.2},{minutes:0},{shrinkage:1}]){
  assert.throws(()=>simulateWfmQueue([{...shift(3),...invalid}]),/WFM_INVALID_INTERVAL/);
 }
});
