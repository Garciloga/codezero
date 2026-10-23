import test from 'node:test';import assert from 'node:assert/strict';
import {FARO_ENTERPRISE_STAGES,initialFaroState,applyFaroEvent,nextStage,estimateWfmStaffing} from '../lib/garciloga4-simulation.ts';
const reasoning="Documenté los hechos comprobados, la alternativa reversible, el costo, el responsable de aprobar y el plan de seguimiento. Los supuestos faltantes se deben confirmar antes de actuar.";
function event(stage,i=0){return {id:'event_'+stage.id,stageId:stage.id,optionId:stage.options[i].id,actorRole:stage.role,justification:reasoning,evidence:['acta','log'],occurredAt:'2026-10-11T00:00:00Z'};}
test('six company-wide chapters persist their consequences with deterministic replay',()=>{
 let state=initialFaroState('cuenta_faro');for(const stage of FARO_ENTERPRISE_STAGES){assert.equal(nextStage(state).id,stage.id);const e=event(stage);const updated=applyFaroEvent(state,e);assert.equal(applyFaroEvent(updated,e),updated);state=updated;}
 assert.equal(state.events.length,6);assert.equal(nextStage(state),null);assert.notDeepEqual(state.metrics,initialFaroState('cuenta_faro').metrics);
});
test('a defective onboarding decision changes later operational risk',()=>{
 const weak=applyFaroEvent(initialFaroState('cuenta_faro'),event(FARO_ENTERPRISE_STAGES[0],1));
 const strong=applyFaroEvent(initialFaroState('cuenta_faro'),event(FARO_ENTERPRISE_STAGES[0],0));
 assert.ok(weak.metrics.ticketBacklog>strong.metrics.ticketBacklog);
 assert.ok(weak.metrics.unresolvedRisk>strong.metrics.unresolvedRisk);
});
test('reject replay changes, wrong role, phase skip and empty evidence',()=>{
 const state=initialFaroState('cuenta_faro');const first=event(FARO_ENTERPRISE_STAGES[0]);
 assert.throws(()=>applyFaroEvent(state,event(FARO_ENTERPRISE_STAGES[2])),/STAGE_OUT_OF_ORDER/);
 assert.throws(()=>applyFaroEvent(state,{...first,actorRole:'engineering'}),/ROLE_NOT_AUTHORIZED/);
 assert.throws(()=>applyFaroEvent(state,{...first,evidence:['acta']}),/INSUFFICIENT_EVIDENCE/);
 assert.throws(()=>applyFaroEvent(state,{...first,justification:'ok'}),/INSUFFICIENT_REASONING/);
 assert.throws(()=>applyFaroEvent(applyFaroEvent(state,first),{...first,optionId:'ONB-RUSH'}),/EVENT_REPLAY_CONFLICT/);
});
test('WFM captures shrinkage and occupancy, but never advertises SLA guarantees',()=>{
 const p=estimateWfmStaffing({contacts:390,averageHandleMinutes:8,intervalMinutes:360,shrinkage:.25,targetOccupancy:.8,availableAgents:10,costPerAgent:1500});
 assert.equal(p.requiredAgents,15);assert.equal(p.gap,5);assert.equal(p.estimatedIncrementalCost,7500);
 assert.equal(p.model,'deterministic_synthetic_not_sla_forecast');
});
test('WFM rejects unbounded load or implausible occupancy',()=>{
 const x={contacts:10,averageHandleMinutes:8,intervalMinutes:360,shrinkage:.1,targetOccupancy:.8,availableAgents:4,costPerAgent:100};
 assert.throws(()=>estimateWfmStaffing({...x,targetOccupancy:1}),/INVALID_CAPACITY_INPUT/);
 assert.throws(()=>estimateWfmStaffing({...x,shrinkage:1}),/INVALID_CAPACITY_INPUT/);
});
