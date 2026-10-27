import {explore,type ExplorationInput,type Journey} from './retrospective.ts';
import type {Command,Scenario} from './engine.ts';

export type ExplorationOutcomeDifference={
 metric:string;original:number;alternative:number;difference:number;
};
export type ExplorationPresentation={
 schemaVersion:1;
 kind:'exploration_presentation';
 scenario:string;
 version:number;
 forkSequence:number;
 status:'in_progress'|'completed';
 current:{id:string;title:string;choices:{id:string;label:string}[]};
 timeline:Journey['nodes'];
 edges:Journey['edges'];
 outcomeDifferences:ExplorationOutcomeDifference[]|null;
 outcomesAreSimulated:true;
 causalBasis:'scenario_rule_replay';
 requiresReview:true;
 grantsIndependentEvidence:false;
};

/** Shared web/Android wire contract. Pure projection AFTER server authorization.
 * Never serialize the Scenario itself: only the explored prefix, current node
 * choices, observed effects, and (if finished) simulated metric differences.
 */
export function presentExploration(
 scenario:Scenario,original:Command[],input:ExplorationInput,allowed:boolean,
):ExplorationPresentation{
 const result=explore(scenario,original,input,allowed);
 const last=result.journey.nodes.at(-1);
 if(!last)throw Error('INVALID_EXPLORATION_JOURNEY');
 return {
  schemaVersion:1,kind:'exploration_presentation',
  scenario:result.journey.scenario,version:result.journey.version,
  forkSequence:result.forkSequence,
  status:result.journey.finished?'completed':'in_progress',
  current:{id:last.id,title:last.title,choices:result.journey.choices.map(({id,label})=>({id,label}))},
  timeline:result.journey.nodes,
  edges:result.journey.edges,
  outcomeDifferences:result.comparison?.map(({metric,original,alternative,difference})=>({metric,original,alternative,difference}))??null,
  outcomesAreSimulated:true,causalBasis:'scenario_rule_replay',
  requiresReview:true,grantsIndependentEvidence:false,
 };
}
