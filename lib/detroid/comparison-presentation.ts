import type {Command,Metrics} from './engine.ts';
import type {DescriptiveSignal,ObservedDecisionConsequences} from './saved-comparison.ts';
import {compareSavedAttempts} from './saved-comparison.ts';

export type SavedComparisonResult=ReturnType<typeof compareSavedAttempts>;
export type PresentedDecision={
 sequence:number;choice:string;label:string;
 confidenceDeclared:number;assistance:Command['assistance'];
};
export type PresentedConsequences={
 immediate:Metrics;
 observedDeferred:{observedSequence:number;node:string;delta:Metrics}[];
 cumulativeFromInitial:Metrics;
 descriptiveSignals:DescriptiveSignal[];
};
export type PresentedNode={
 node:string;title:string;presence:'both'|'left_only'|'right_only';
 left:PresentedDecision|null;right:PresentedDecision|null;
 differences:{choiceChanged:boolean|null;reasonChanged:boolean|null;
  confidenceDelta:number|null;sequenceDelta:number|null;assistanceChanged:boolean|null};
 consequences:{left:PresentedConsequences|null;right:PresentedConsequences|null};
};
export type ComparisonPresentation={
 schemaVersion:1;kind:'saved_attempt_comparison_presentation';
 scenario:string;version:number;
 left:{id:string;revision:number};right:{id:string;revision:number};
 basis:'same_scenario_version';causalBasis:'scenario_rule_replay';
 outcomesAreSimulated:true;confidenceIsSelfReported:true;
 requiresReview:true;grantsIndependentEvidence:false;
 reasonTextIncluded:false;
 summary:{sharedNodes:number;leftOnlyNodes:number;rightOnlyNodes:number;
  changedChoices:number;changedReasons:number;changedAssistance:number};
 nodes:PresentedNode[];
 metrics:{metric:string;left:number;right:number;difference:number}[];
 assistance:SavedComparisonResult['assistance'];
};

const MAX_ROWS=1024,MAX_METRICS=128,MAX_EFFECTS=4096;
const forbidden=new Set(['__proto__','constructor','prototype']);
function finiteMetricMap(metrics:Metrics):Metrics{
 if(!metrics||typeof metrics!=='object'||Array.isArray(metrics)||Object.keys(metrics).length>MAX_METRICS)throw Error('PRESENTATION_LIMIT');
 const result:Metrics={};
 for(const [key,value] of Object.entries(metrics)){
  if(forbidden.has(key)||!Number.isFinite(value))throw Error('INVALID_PRESENTATION_METRIC');
  result[key]=value;
 }
 return result;
}
function projectConsequences(source:ObservedDecisionConsequences|null):PresentedConsequences|null{
 if(!source)return null;
 if(source.observedDeferred.length>MAX_EFFECTS)throw Error('PRESENTATION_LIMIT');
 return {immediate:finiteMetricMap(source.immediate),
  observedDeferred:source.observedDeferred.map(effect=>({observedSequence:effect.observedSequence,node:effect.node,delta:finiteMetricMap(effect.delta)})),
  cumulativeFromInitial:finiteMetricMap(source.cumulativeFromInitial),
  descriptiveSignals:[...source.descriptiveSignals]};
}
/** Only call after the service has authorized both completed attempts and the
 * comparison has been computed. Never pass untrusted client JSON as the source.
 * Redacts free-text justifications by construction; changed/not-changed is kept.
 * Does not reveal request IDs, unvisited scenes, pending rules, rubrics or mastery.
 */
export function presentSavedComparison(comparison:SavedComparisonResult):ComparisonPresentation{
 if(!comparison||comparison.kind!=='saved_attempt_comparison'||
    comparison.requiresReview!==true||comparison.grantsIndependentEvidence!==false||
    comparison.basis!=='same_scenario_version'||comparison.causalBasis!=='scenario_rule_replay'||
    comparison.outcomesAreSimulated!==true||comparison.confidenceIsSelfReported!==true)throw Error('INVALID_PRESENTATION_SOURCE');
 if(comparison.decisions.length>MAX_ROWS||comparison.metrics.length>MAX_METRICS)throw Error('PRESENTATION_LIMIT');
 const totalDeferred=comparison.decisions.reduce((total,row)=>total+
  (row.leftConsequences?.observedDeferred.length??0)+(row.rightConsequences?.observedDeferred.length??0),0);
 if(totalDeferred>MAX_EFFECTS)throw Error('PRESENTATION_LIMIT');
 const project=(source:typeof comparison.decisions[number]['left']):PresentedDecision|null=>
  source?{sequence:source.sequence,choice:source.choice,label:source.label,
   confidenceDeclared:source.confidence,assistance:source.assistance}:null;
 const nodes=comparison.decisions.map((row):PresentedNode=>({
  node:row.node,title:row.title,presence:row.presence,
  left:project(row.left),right:project(row.right),
  differences:{choiceChanged:row.choiceChanged,reasonChanged:row.reasonChanged,
   confidenceDelta:row.confidenceDifference,sequenceDelta:row.sequenceDifference,
   assistanceChanged:row.assistanceChanged},
  consequences:{left:projectConsequences(row.leftConsequences),right:projectConsequences(row.rightConsequences)},
 }));
 const metrics=comparison.metrics.map(row=>{
  if(!Number.isFinite(row.left)||!Number.isFinite(row.right)||!Number.isFinite(row.difference))throw Error('INVALID_PRESENTATION_METRIC');
  return {metric:row.metric,left:row.left,right:row.right,difference:row.difference};
 });
 return {schemaVersion:1,kind:'saved_attempt_comparison_presentation',
  scenario:comparison.scenario,version:comparison.version,
  left:{...comparison.left},right:{...comparison.right},basis:'same_scenario_version',
  causalBasis:'scenario_rule_replay',outcomesAreSimulated:true,confidenceIsSelfReported:true,
  requiresReview:true,grantsIndependentEvidence:false,reasonTextIncluded:false,
  summary:{sharedNodes:nodes.filter(row=>row.presence==='both').length,
   leftOnlyNodes:nodes.filter(row=>row.presence==='left_only').length,
   rightOnlyNodes:nodes.filter(row=>row.presence==='right_only').length,
   changedChoices:nodes.filter(row=>row.differences.choiceChanged===true).length,
   changedReasons:nodes.filter(row=>row.differences.reasonChanged===true).length,
   changedAssistance:nodes.filter(row=>row.differences.assistanceChanged===true).length},
  nodes,metrics,assistance:{left:{...comparison.assistance.left},right:{...comparison.assistance.right}}};
}
