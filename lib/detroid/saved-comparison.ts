import {replay,type Command,type Event,type Scenario,type Metrics} from './engine.ts';
import {analyzeObservedConsequences,type CausalAnalysis,type CausalObservation} from './causal-analysis.ts';

export type ComparisonAttempt={id:string;revision:number;scenarioId:string;scenarioVersion:number;commands:Command[]};
export type ComparedDecision={sequence:number;choice:string;label:string;reason:string;confidence:number;assistance:Command['assistance']};
export type DescriptiveSignal='multi_metric_impact'|'mixed_signed_effects'|'observed_deferred_effect';
export type ObservedDecisionConsequences={
 immediate:Metrics;
 observedDeferred:{observedSequence:number;node:string;delta:Metrics}[];
 cumulativeFromInitial:Metrics;
 descriptiveSignals:DescriptiveSignal[];
};
export type DecisionComparison={
 node:string;title:string;left:ComparedDecision|null;right:ComparedDecision|null;
 choiceChanged:boolean|null;assistanceChanged:boolean|null;
 /** These fields describe observations, never competency or causal performance. */
 presence:'both'|'left_only'|'right_only';
 reasonChanged:boolean|null;
 confidenceDifference:number|null;
 sequenceDifference:number|null;
 leftConsequences:ObservedDecisionConsequences|null;
 rightConsequences:ObservedDecisionConsequences|null;
};

function observedByCause(analysis:CausalAnalysis):Map<number,ObservedDecisionConsequences>{
 const deferred=new Map<number,CausalObservation[]>();
 for(const observation of analysis.observations){
  if(observation.timing!=='deferred')continue;
  const list=deferred.get(observation.cause.sequence)??[];
  list.push(observation);deferred.set(observation.cause.sequence,list);
 }
 return new Map(analysis.steps.map(step=>{
  const delayed=deferred.get(step.sequence)??[];
  const impacts=[step.immediate,...delayed.map(entry=>entry.delta)];
  const changedMetrics=new Set(impacts.flatMap(delta=>Object.entries(delta).filter(([,value])=>value!==0).map(([metric])=>metric)));
  const values=impacts.flatMap(delta=>Object.values(delta)).filter(value=>value!==0);
  const signals:DescriptiveSignal[]=[];
  if(changedMetrics.size>1)signals.push('multi_metric_impact');
  if(values.some(value=>value>0)&&values.some(value=>value<0))signals.push('mixed_signed_effects');
  if(delayed.length)signals.push('observed_deferred_effect');
  return [step.sequence,{
   immediate:{...step.immediate},
   observedDeferred:delayed.map(entry=>({observedSequence:entry.observed.sequence,node:entry.observed.node,delta:{...entry.delta}})),
   cumulativeFromInitial:{...step.cumulative},descriptiveSignals:signals,
  }] as const;
 }));
}

/** Candidate pure projection; NOT wired to API/UI.
 * Caller must authenticate, authorize both personal attempts and check the selected
 * revisions and comparison policy before invoking. This function is not an access
 * boundary. It never reads repositories, writes evidence or establishes mastery.
 * Signed metric movement is descriptive: metric direction does not mean better/worse.
 */
export function compareSavedAttempts(scenario:Scenario,left:ComparisonAttempt,right:ComparisonAttempt){
 const valid=(source:ComparisonAttempt)=>typeof source?.id==='string'&&/^[a-zA-Z0-9_-]{1,100}$/.test(source.id)&&Number.isSafeInteger(source.revision)&&source.revision>=0;
 if(!valid(left)||!valid(right)||left.id===right.id)throw Error('INVALID_COMPARISON');
 if([left,right].some(source=>source.scenarioId!==scenario.id||source.scenarioVersion!==scenario.version))throw Error('COMPARISON_VERSION_MISMATCH');
 const a=replay(scenario,left.commands),b=replay(scenario,right.commands);
 if(!a.finished||!b.finished)throw Error('ATTEMPT_NOT_FINISHED');
 const leftCausal=observedByCause(analyzeObservedConsequences(scenario,left.commands));
 const rightCausal=observedByCause(analyzeObservedConsequences(scenario,right.commands));
 const scenes=new Map(scenario.nodes.map(node=>[node.id,node]));
 const project=(event:Event|undefined):ComparedDecision|null=>{
  if(!event)return null;
  const choice=scenes.get(event.node)!.choices.find(option=>option.id===event.choice)!;
  return {sequence:event.sequence,choice:event.choice,label:choice.label,reason:event.reason,confidence:event.confidence,assistance:event.assistance};
 };
 // Branching routes change sequence numbers: align only by stable scene ID.
 const leftEvents=new Map(a.events.map(event=>[event.node,event])),rightEvents=new Map(b.events.map(event=>[event.node,event]));
 const nodes=[...new Set([...a.events.map(event=>event.node),...b.events.map(event=>event.node)])];
 const decisions:DecisionComparison[]=nodes.map(node=>{
  const l=project(leftEvents.get(node)),r=project(rightEvents.get(node));
  return {node,title:scenes.get(node)!.title,left:l,right:r,
   choiceChanged:l&&r?l.choice!==r.choice:null,
   assistanceChanged:l&&r?l.assistance!==r.assistance:null,
   presence:l&&r?'both':l?'left_only':'right_only',
   reasonChanged:l&&r?l.reason!==r.reason:null,
   confidenceDifference:l&&r?r.confidence-l.confidence:null,
   sequenceDifference:l&&r?r.sequence-l.sequence:null,
   leftConsequences:l?leftCausal.get(l.sequence)??null:null,
   rightConsequences:r?rightCausal.get(r.sequence)??null:null};
 });
 const metrics=Object.keys(scenario.initial).map(metric=>{
  const difference=b.metrics[metric]-a.metrics[metric];
  if(!Number.isFinite(difference))throw Error('COMPARISON_OVERFLOW');
  return {metric,left:a.metrics[metric],right:b.metrics[metric],difference};
 });
 const assistance=(events:Event[])=>({guided:events.filter(event=>event.assistance==='guided').length,independent:events.filter(event=>event.assistance==='independent').length});
 return {kind:'saved_attempt_comparison' as const,scenario:scenario.id,version:scenario.version,
  left:{id:left.id,revision:left.revision},right:{id:right.id,revision:right.revision},
  basis:'same_scenario_version' as const,sameCase:true as const,requiresReview:true as const,grantsIndependentEvidence:false as const,
  confidenceIsSelfReported:true as const,causalBasis:'scenario_rule_replay' as const,outcomesAreSimulated:true as const,
  decisions,metrics,assistance:{left:assistance(a.events),right:assistance(b.events)}};
}
