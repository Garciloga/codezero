import {replay,type Command,type Event,type Metrics,type Scenario} from './engine.ts';

export type CausalObservation = {
  timing: 'immediate' | 'deferred';
  cause: {sequence:number;node:string;choice:string};
  observed: {sequence:number;node:string};
  delta: Metrics;
  /** Only a rule defined by this scenario, not empirical causal inference. */
  verification: 'scenario_rule_replay';
};
export type ConsequenceStep = {
  sequence:number;
  node:string;
  choice:string;
  immediate:Metrics;
  deferredObserved:CausalObservation[];
  cumulative:Metrics;
};
export type CausalAnalysis = {
  kind:'observed_causal_analysis';
  scenario:string;
  version:number;
  basis:'scenario_rule_replay';
  finished:true;
  requiresReview:true;
  grantsIndependentEvidence:false;
  steps:ConsequenceStep[];
  observations:CausalObservation[];
  finalMetrics:Metrics;
};

/** Finished-attempt projection. This pure function grants no access: its caller must
 * authorize the attempt and fetch the immutable scenario from trusted storage.
 * Causal links mean scenario-declared arithmetic, never real-world causation.
 * Untriggered delayed effects and unvisited choices are deliberately omitted.
 */
export function analyzeObservedConsequences(scenario:Scenario,commands:Command[]):CausalAnalysis {
  const state=replay(scenario,commands);
  if(!state.finished)throw Error('ATTEMPT_NOT_FINISHED');
  const scenes=new Map(scenario.nodes.map(scene=>[scene.id,scene]));
  const choices=new Map(state.events.map(event=>{
    const option=scenes.get(event.node)!.choices.find(choice=>choice.id===event.choice)!;
    return [event.sequence,option] as const;
  }));
  const observations:CausalObservation[]=[];
  const steps:ConsequenceStep[]=state.events.map((event:Event)=>{
    const option=choices.get(event.sequence)!;
    const destination=option.next;
    const cause={sequence:event.sequence,node:event.node,choice:event.choice};
    const observed={sequence:event.sequence,node:destination};
    const immediate:Metrics={...option.delta};
    observations.push({timing:'immediate',cause,observed,delta:{...immediate},verification:'scenario_rule_replay'});
    const deferredObserved:CausalObservation[]=event.triggered.map(key=>{
      const match=/^([1-9]\d*)-(0|[1-9]\d*)$/.exec(key);
      if(!match)throw Error('INVALID_CAUSAL_TRACE');
      const sourceSequence=Number(match[1]),index=Number(match[2]);
      const source=state.events[sourceSequence-1],rule=choices.get(sourceSequence)?.later?.[index];
      if(!source||source.sequence>event.sequence||!rule||rule.at!==destination)throw Error('INVALID_CAUSAL_TRACE');
      return {timing:'deferred' as const,
        cause:{sequence:source.sequence,node:source.node,choice:source.choice},
        observed:{sequence:event.sequence,node:destination},delta:{...rule.delta},
        verification:'scenario_rule_replay' as const};
    });
    observations.push(...deferredObserved);
    const cumulative:Metrics={};
    for(const metric of Object.keys(scenario.initial)){
      const difference=event.after[metric]-scenario.initial[metric];
      if(!Number.isFinite(difference))throw Error('CAUSAL_OVERFLOW');
      cumulative[metric]=difference;
    }
    return {sequence:event.sequence,node:event.node,choice:event.choice,
      immediate,deferredObserved,cumulative};
  });
  return {kind:'observed_causal_analysis',scenario:scenario.id,version:scenario.version,
    basis:'scenario_rule_replay',finished:true,requiresReview:true,grantsIndependentEvidence:false,
    steps,observations,finalMetrics:{...state.metrics}};
}
