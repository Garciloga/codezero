import test from "node:test";
import assert from "node:assert/strict";
import {FARO_ENTERPRISE_STAGES,applyFaroEvent,initialFaroState} from "../lib/garciloga4-simulation.ts";
import {coursePacket,workloadFromHistory} from "../lib/garciloga4-cross-course.ts";
import {simulateWfmQueue,evenlyDistributeContacts} from "../lib/garciloga4-wfm.ts";

const justification="Explico el origen de los datos, la responsabilidad por el cambio, los costos de recuperación, la evidencia obtenida y el impacto en la siguiente función. Esta elección necesitará seguimiento y revisión independiente documentada.";
function build(choiceIds){
 let state=initialFaroState("faro_tenant_isolated");
 for(const [i,choice] of choiceIds.entries()){
  const stage=FARO_ENTERPRISE_STAGES[i];
  const event={id:"synthetic-event-"+i,stageId:stage.id,optionId:choice,
   actorRole:stage.role,justification,evidence:["fake-evidence-"+i,"fake-review-"+i],
   occurredAt:"2026-10-12T09:00:00.000Z"};
  state=applyFaroEvent(state,event);
 }
 return state;
}
const plan=state=>simulateWfmQueue(
 evenlyDistributeContacts(workloadFromHistory(state),6).map((contacts,i)=>({
 label:"H"+(i+1),minutes:60,incomingContacts:contacts,scheduledAgents:3,
 shrinkage:.2,averageHandleMinutes:8,occupancyCeiling:.8,agentCostPerInterval:420
 })));
test("six-stage synthetic company retains cause/effect across programs and finance",()=>{
 const reviewed=build(["ONB-APPROVE","SUP-TRACE","WFM-BALANCE",
   "WAR-COORD","KAM-VALUE","GRC-EVIDENCE"]);
 const debt=build(["ONB-RUSH","SUP-CLOSE","WFM-OVERWORK",
   "WAR-GUESS","KAM-DISCOUNT","GRC-CHECK"]);
 assert.equal(reviewed.events.length,6);assert.equal(debt.events.length,6);
 assert.equal(workloadFromHistory(debt)-workloadFromHistory(reviewed),240); // +120 +85 vs -35
 const capacityReviewed=plan(reviewed),capacityDebt=plan(debt);
 assert.equal(capacityReviewed.slaGuarantee,false);
 assert.equal(capacityDebt.totalCost,capacityReviewed.totalCost);
 assert.ok(capacityDebt.finalBacklog>capacityReviewed.finalBacklog);
 assert.ok(debt.metrics.unresolvedRisk>reviewed.metrics.unresolvedRisk);
 assert.ok(debt.metrics.customerTrust<reviewed.metrics.customerTrust);
});
test("course-to-course packet is role-redacted in six-stage timeline",()=>{
 const state=build(["ONB-RUSH","SUP-CLOSE","WFM-OVERWORK",
   "WAR-GUESS","KAM-DISCOUNT","GRC-CHECK"]);
 const operational=coursePacket(state,"workforce_management","workforce");
 const negotiator=coursePacket(state,"key_account_management","customer_success");
 const auditor=coursePacket(state,"grc","compliance");
 assert.ok(operational.briefingFactCodes.includes("REOPENED_TICKET_CLUSTER"));
 assert.equal(operational.visibleMetrics.renewalConfidence,undefined);
 assert.equal(operational.visibleMetrics.unresolvedRisk,undefined);
 assert.ok(negotiator.briefingFactCodes.includes("UNSIGNED_IMPLEMENTATION_ACCEPTANCE"));
 assert.equal(negotiator.visibleMetrics.operationalCost,undefined);
 assert.ok(auditor.briefingFactCodes.includes("UNAPPROVED_COMMERCIAL_CONCESSION"));
 assert.equal(auditor.visibleMetrics.renewalConfidence,undefined);
 assert.equal(auditor.projectedContacts,null);
 assert.throws(()=>coursePacket(state,"grc","support"),/COURSE_ROLE_DENIED/);
 const packetOnly=JSON.stringify(auditor);
 assert.ok(!packetOnly.includes("SUMMARIZED_OTHER_USERS")); // synthetic-only
 assert.ok(!packetOnly.includes("fake-evidence-"));
 assert.ok(!packetOnly.includes("La decisión"));
});
test("last stage is stable and replaying an event cannot change historical simulation",()=>{
 const state=build(["ONB-APPROVE","SUP-TRACE","WFM-BALANCE",
   "WAR-COORD","KAM-VALUE","GRC-EVIDENCE"]);
 assert.equal(coursePacket(state,"grc","compliance").nextStageId,null);
 const last=state.events.at(-1);
 assert.equal(applyFaroEvent(state,last),state);
 assert.throws(()=>applyFaroEvent(state,{...last,optionId:"GRC-CHECK"}),/EVENT_REPLAY_CONFLICT/);
});
