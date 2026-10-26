import {replay,type Command,type Event,type Scenario} from './engine.ts';

export type ComparisonAttempt={id:string;revision:number;scenarioId:string;scenarioVersion:number;commands:Command[]};
export type ComparedDecision={sequence:number;choice:string;label:string;reason:string;confidence:number;assistance:Command['assistance']};
export type DecisionComparison={node:string;title:string;left:ComparedDecision|null;right:ComparedDecision|null;choiceChanged:boolean|null;assistanceChanged:boolean|null};
export type DecisionComparisonDimensions=DecisionComparison&{reasonChanged:boolean|null;confidenceDifference:number|null};

/** Candidate pure projection; NOT wired to API/UI.
 * Caller must authenticate, authorize both personal attempts and check the selected
 * revisions and comparison policy before invoking. This function is not an access
 * boundary. It never reads repositories, writes evidence or establishes mastery.
 */
export function compareSavedAttempts(scenario:Scenario,left:ComparisonAttempt,right:ComparisonAttempt){
 const valid=(source:ComparisonAttempt)=>source&&typeof source.id==='string'&&/^[a-zA-Z0-9_-]{1,100}$/.test(source.id)&&Number.isSafeInteger(source.revision)&&source.revision>=0&&Array.isArray(source.commands);
 if(!valid(left)||!valid(right)||left.id===right.id)throw Error('INVALID_COMPARISON');
 if([left,right].some(source=>source.scenarioId!==scenario.id||source.scenarioVersion!==scenario.version))throw Error('COMPARISON_VERSION_MISMATCH');
 const a=replay(scenario,left.commands),b=replay(scenario,right.commands);
 if(!a.finished||!b.finished)throw Error('ATTEMPT_NOT_FINISHED');
 const scenes=new Map(scenario.nodes.map(node=>[node.id,node]));
 const project=(event:Event|undefined):ComparedDecision|null=>{
  if(!event)return null;
  const choice=scenes.get(event.node)!.choices.find(option=>option.id===event.choice)!;
  return {sequence:event.sequence,choice:event.choice,label:choice.label,reason:event.reason,confidence:event.confidence,assistance:event.assistance};
 };
 // A branching route changes sequence numbers. Align only by stable scene ID,
 // retaining each side's own sequence. A scene not visited on a side is unknown.
 const leftEvents=new Map(a.events.map(event=>[event.node,event])),rightEvents=new Map(b.events.map(event=>[event.node,event]));
 const nodes=[...new Set([...a.events.map(event=>event.node),...b.events.map(event=>event.node)])];
 const decisions:DecisionComparisonDimensions[]=nodes.map(node=>{
  const l=project(leftEvents.get(node)),r=project(rightEvents.get(node));
  return {node,title:scenes.get(node)!.title,left:l,right:r,choiceChanged:l&&r?l.choice!==r.choice:null,assistanceChanged:l&&r?l.assistance!==r.assistance:null,reasonChanged:l&&r?l.reason!==r.reason:null,confidenceDifference:l&&r?r.confidence-l.confidence:null};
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
  decisionOrder:{left:a.events.map(e=>e.node),right:b.events.map(e=>e.node)},
  decisions,metrics,assistance:{left:assistance(a.events),right:assistance(b.events)}};
}
