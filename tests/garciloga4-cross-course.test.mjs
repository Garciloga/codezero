import test from "node:test";
import assert from "node:assert/strict";
import {applyFaroEvent,FARO_ENTERPRISE_STAGES,initialFaroState} from "../lib/garciloga4-simulation.ts";
import {
  coursePacket,crossCourseImpacts,permittedCourseImpacts,
  validateCrossCourseRules,workloadFromHistory,
} from "../lib/garciloga4-cross-course.ts";
const justification="Se documentaron impactos interdepartamentales, incertidumbre, la evidencia observada y las alternativas razonables. Se requiere validación independiente antes de ejecutar cambios reales.";
function event(stage,i=0){
 return {id:"e-"+stage.id,stageId:stage.id,optionId:stage.options[i].id,
 actorRole:stage.role,justification,evidence:["log_sintetico","acta_de_revision"],occurredAt:"2026-10-12T01:00:00Z"};
}
test("published rule registry only references existing controlled stages and courses",()=>{
 assert.equal(validateCrossCourseRules(),true);
});
test("an onboarding shortcut becomes measurable workload in other courses",()=>{
 const base=initialFaroState("faro_1");
 const good=applyFaroEvent(base,event(FARO_ENTERPRISE_STAGES[0],0));
 const bad=applyFaroEvent(base,event(FARO_ENTERPRISE_STAGES[0],1));
 const before=coursePacket(base,"customer_support","support");
 const improvement=coursePacket(good,"customer_support","support");
 const consequence=coursePacket(bad,"customer_support","support");
 assert.equal(before.projectedContacts,240);
 assert.equal(improvement.projectedContacts,240);
 assert.equal(consequence.projectedContacts,360);
 assert.equal(consequence.briefingFactCodes.includes("MISSING_IMPLEMENTATION_OWNERS"),true);
 assert.equal(consequence.visibleMetrics.ticketBacklog>improvement.visibleMetrics.ticketBacklog,true);
 assert.equal(coursePacket(bad,"workforce_management","workforce").projectedContacts,360);
 assert.ok(coursePacket(bad,"key_account_management","customer_success").impacts.length>0);
});
test("a bad support closure increases the queue in WFM; documented escalation reduces forecast",()=>{
 const first=applyFaroEvent(initialFaroState("faro_1"),event(FARO_ENTERPRISE_STAGES[0],1));
 const bad=applyFaroEvent(first,event(FARO_ENTERPRISE_STAGES[1],1));
 const good=applyFaroEvent(first,event(FARO_ENTERPRISE_STAGES[1],0));
 assert.equal(workloadFromHistory(bad),445);
 assert.equal(workloadFromHistory(good),325);
});
test("war room leaks neither role-restricted audit nor commercial fact into unrelated roles",()=>{
 let state=initialFaroState("faro_1");
 for(let i=0;i<5;i++)state=applyFaroEvent(state,event(FARO_ENTERPRISE_STAGES[i],i===0?1:i===3?1:0));
 const legal=coursePacket(state,"key_account_management","legal");
 assert.ok(legal.briefingFactCodes.includes("UNVERIFIED_PUBLIC_RECOVERY_ETA"));
 assert.throws(()=>coursePacket(state,"key_account_management","engineering"),/COURSE_ROLE_DENIED/);
 assert.equal(legal.visibleMetrics.ticketBacklog,undefined);
 assert.equal(legal.visibleMetrics.unresolvedRisk!==undefined,true);
 assert.equal(legal.projectedContacts,null);
 assert.ok(!legal.replayFingerprint.includes("SUP-TRACE"));
 assert.ok(!legal.replayFingerprint.includes("WFM-OVERWORK"));
 assert.ok(permittedCourseImpacts(state,"grc","compliance").every(x=>x.allowedRoles.includes("compliance")));
});
test("deterministic replay and protected null next stage for completed course",()=>{
 const initial=initialFaroState("faro_1"),e=event(FARO_ENTERPRISE_STAGES[0],1);
 const state=applyFaroEvent(initial,e),again=applyFaroEvent(state,e);
 assert.deepEqual(crossCourseImpacts(state),crossCourseImpacts(again));
 assert.deepEqual(coursePacket(state,"onboarding","onboarding"),coursePacket(again,"onboarding","onboarding"));
 assert.equal(coursePacket(state,"onboarding","onboarding").nextStageId,null);
 assert.equal(coursePacket(initial,"onboarding","onboarding").nextStageId,"ONB-01");
});
test("tampered course history with reordered roles cannot issue a packet",()=>{
 const state=initialFaroState("faro_1");
 const forged={...state,events:[{...event(FARO_ENTERPRISE_STAGES[1]),actorRole:"onboarding"}]};
 assert.throws(()=>crossCourseImpacts(forged),/UNTRUSTED_FARO_HISTORY/);
});


test("fabricated company metrics are not accepted as cross-course evidence",()=>{
 const normal=applyFaroEvent(initialFaroState("faro_1"),event(FARO_ENTERPRISE_STAGES[0],1));
 const forged={...normal,metrics:{...normal.metrics,ticketBacklog:0}};
 assert.throws(()=>coursePacket(forged,"workforce_management","workforce"),/TAMPERED_COMPANY_METRICS/);
});
