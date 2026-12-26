import {replay,type Command,type Metrics,type Scenario} from './engine.ts';
import {analyzeObservedConsequences,type CausalObservation} from './causal-analysis.ts';

export type AuditedEffect = {
 timing:'immediate'|'deferred';
 source:{sequence:number;node:string;choice:string};
 observedSequence:number;
 declaredDelta:Metrics;
};
export type AuditedDecision = {
 sequence:number;node:string;choice:string;
 before:Metrics;after:Metrics;observedChange:Metrics;
 cumulativeFromInitial:Metrics;
 appliedEffects:AuditedEffect[];
};
export type SourceSummary = {
 sequence:number;node:string;choice:string;
 observedAt:number[];effectCount:number;metricKeys:string[];
};
export type CausalAudit = {
 schemaVersion:1;kind:'observed_causal_audit';
 scenario:string;version:number;
 consistency:'exact_replay';causalBasis:'scenario_rule_replay';
 requiresReview:true;outcomesAreSimulated:true;grantsIndependentEvidence:false;
 steps:AuditedDecision[];sources:SourceSummary[];finalMetrics:Metrics;
};

const MAX_AUDIT_COMMANDS=1024;
const MAX_AUDIT_OBSERVATIONS=4096;
const MAX_AUDIT_METRIC_CELLS=65536;

/** Audit of effects that actually fired on a completed, already-authorized attempt.
 * Replay checks the original decisions; this reconciles each observed arithmetic
 * effect against the resulting snapshots in the engine's exact application order.
 * No pending rules, alternate edges, request IDs or competency judgments escape.
 * The causal relationship is scenario-defined, not empirical causal inference.
 */
export function auditObservedCausality(scenario:Scenario,commands:Command[]):CausalAudit{
 if(!Array.isArray(commands)||commands.length>MAX_AUDIT_COMMANDS)throw Error('CAUSAL_AUDIT_LIMIT');
 const metricKeys=Object.keys(scenario.initial);
 if(metricKeys.length>MAX_AUDIT_METRIC_CELLS)throw Error('CAUSAL_AUDIT_LIMIT');
 const state=replay(scenario,commands);
 if(!state.finished)throw Error('ATTEMPT_NOT_FINISHED');
 const analysis=analyzeObservedConsequences(scenario,commands);
 if(analysis.observations.length>MAX_AUDIT_OBSERVATIONS||
    state.events.length*metricKeys.length>MAX_AUDIT_METRIC_CELLS||
    analysis.observations.length*metricKeys.length>MAX_AUDIT_METRIC_CELLS)throw Error('CAUSAL_AUDIT_LIMIT');
 const observed=new Map<number,CausalObservation[]>();
 const sources=new Map<number,{observedAt:Set<number>;effectCount:number;metricKeys:Set<string>}>();
 for(const effect of analysis.observations){
  const row=observed.get(effect.observed.sequence)??[];
  row.push(effect);observed.set(effect.observed.sequence,row);
  const source=sources.get(effect.cause.sequence)??{observedAt:new Set<number>(),effectCount:0,metricKeys:new Set<string>()};
  source.effectCount++;
  source.observedAt.add(effect.observed.sequence);
  for(const key of Object.keys(effect.delta))source.metricKeys.add(key);
  sources.set(effect.cause.sequence,source);
 }
 const steps:AuditedDecision[]=state.events.map((event,index)=>{
  const causalStep=analysis.steps[index];
  if(causalStep?.sequence!==event.sequence)throw Error('CAUSAL_AUDIT_MISMATCH');
  const effects=observed.get(event.sequence)??[];
  if(effects.length===0||effects[0].timing!=='immediate'||
     effects[0].cause.sequence!==event.sequence)throw Error('CAUSAL_AUDIT_MISMATCH');
  const computed={...event.before};
  for(const effect of effects){
   for(const [metric,change] of Object.entries(effect.delta)){
    const next=computed[metric]+change;
    if(!Number.isFinite(next))throw Error('CAUSAL_AUDIT_OVERFLOW');
    computed[metric]=next;
   }
  }
  const observedChange:Metrics={};
  for(const metric of metricKeys){
   if(computed[metric]!==event.after[metric])throw Error('CAUSAL_AUDIT_MISMATCH');
   const change=event.after[metric]-event.before[metric];
   if(!Number.isFinite(change))throw Error('CAUSAL_AUDIT_OVERFLOW');
   observedChange[metric]=change;
  }
  return {sequence:event.sequence,node:event.node,choice:event.choice,
    before:{...event.before},after:{...event.after},observedChange,
    cumulativeFromInitial:{...causalStep.cumulative},
    appliedEffects:effects.map(effect=>({timing:effect.timing,
      source:{...effect.cause},observedSequence:effect.observed.sequence,declaredDelta:{...effect.delta}}))};
 });
 const summaries:SourceSummary[]=state.events.map(event=>{
  const source=sources.get(event.sequence);
  if(!source)throw Error('CAUSAL_AUDIT_MISMATCH');
  return {sequence:event.sequence,node:event.node,choice:event.choice,
    observedAt:[...source.observedAt],effectCount:source.effectCount,
    metricKeys:[...source.metricKeys].sort()};
 });
 return {schemaVersion:1,kind:'observed_causal_audit',scenario:scenario.id,version:scenario.version,
  consistency:'exact_replay',causalBasis:'scenario_rule_replay',
  requiresReview:true,outcomesAreSimulated:true,grantsIndependentEvidence:false,
  steps,sources:summaries,finalMetrics:{...state.metrics}};
}
