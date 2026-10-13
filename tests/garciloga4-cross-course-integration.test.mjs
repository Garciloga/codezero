import test from "node:test";import assert from "node:assert/strict";
import {applyFaroEvent,FARO_ENTERPRISE_STAGES,initialFaroState} from "../lib/garciloga4-simulation.ts";
import {coursePacket,workloadFromHistory} from "../lib/garciloga4-cross-course.ts";
import {evenlyDistributeContacts,simulateWfmQueue} from "../lib/garciloga4-wfm.ts";
const reason="La alternativa seleccionada identifica responsables de escalación, la evidencia respaldada, el impacto financiero y las medidas de mitigación; el equipo documenta el resultado para una revisión independiente.";
const event=(stage,index,id)=>({id,stageId:stage.id,optionId:stage.options[index].id,actorRole:stage.role,justification:reason,evidence:["ticket_sintetico","bitacora_sintetica"],occurredAt:"2026-10-11T12:00:00Z"});
const wfm=input=>simulateWfmQueue(evenlyDistributeContacts(workloadFromHistory(input),6).map((volume,i)=>({
 label:"T"+(i+1),minutes:60,incomingContacts:volume,scheduledAgents:3,shrinkage:.2,
 averageHandleMinutes:8,occupancyCeiling:.8,agentCostPerInterval:420
})));
test("ONBOARDING choices alter WFM backlog after six same-capacity intervals",()=>{
 const initial=initialFaroState("company_Faro");
 const strong=applyFaroEvent(initial,event(FARO_ENTERPRISE_STAGES[0],0,"evt1"));
 const shortcut=applyFaroEvent(initial,event(FARO_ENTERPRISE_STAGES[0],1,"evt1"));
 const planStrong=wfm(strong),planShortcut=wfm(shortcut);
 assert.equal(planShortcut.totalContacts-planStrong.totalContacts,120);
 assert.ok(planShortcut.finalBacklog>planStrong.finalBacklog);
 assert.equal(planShortcut.totalCost,planStrong.totalCost);
 assert.equal(planShortcut.slaGuarantee,false);
});
test("CASE packets are role-filtered even when the global event log has other facts",()=>{
 let company=initialFaroState("company_Faro");
 company=applyFaroEvent(company,event(FARO_ENTERPRISE_STAGES[0],1,"evt1"));
 company=applyFaroEvent(company,event(FARO_ENTERPRISE_STAGES[1],1,"evt2"));
 const support=coursePacket(company,"customer_support","support");
 const wam=coursePacket(company,"workforce_management","workforce");
 assert.ok(support.briefingFactCodes.includes("MISSING_IMPLEMENTATION_OWNERS"));
 assert.ok(wam.briefingFactCodes.includes("REOPENED_TICKET_CLUSTER"));
 assert.equal(support.visibleMetrics.operationalCost,undefined);
 assert.equal(wam.visibleMetrics.customerTrust,undefined);
 assert.throws(()=>coursePacket(company,"grc","support"),/COURSE_ROLE_DENIED/);
});
