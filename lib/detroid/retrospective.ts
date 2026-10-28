import {practiceActions} from './practice-actions.ts';
import {advance, learnerView, replay, type Command, type Metrics, type Scenario} from './engine.ts';

export type ObservedEffect = {key:string; causeSequence:number; observedSequence:number; delta:Metrics};
export type JourneyNode = {
 id:string; title:string; status:'visited'|'current'|'completed';
 decision:null|{sequence:number; choice:string; label:string; reason:string; confidence:number; assistance:Command['assistance']; before:Metrics; after:Metrics; effects:ObservedEffect[]};
};
export type Journey = {
 scenario:string; version:number; finished:boolean; current:string;
 nodes:JourneyNode[]; edges:{from:string;to:string;sequence:number}[];
 choices:{id:string;label:string}[];
};

/** Server projection, after live authorization. Never send Scenario to the browser.
 * Alternatives not taken and effects not yet observed remain absent, even at completion.
 */
export function journey(scenario:Scenario, commands:Command[]):Journey {
 const state=replay(scenario,commands);
 const scenes=new Map(scenario.nodes.map(node=>[node.id,node]));
 const effects=(sequence:number):ObservedEffect[]=>{
  const event=state.events[sequence-1];
  return event.triggered.map(key=>{
   const [cause,index]=key.split('-').map(Number), source=state.events[cause-1];
   const choice=scenes.get(source.node)!.choices.find(option=>option.id===source.choice)!;
   return {key,causeSequence:cause,observedSequence:sequence,delta:{...choice.later![index].delta}};
  });
 };
 const nodes:JourneyNode[]=state.events.map(event=>{
  const scene=scenes.get(event.node)!, choice=scene.choices.find(option=>option.id===event.choice)!;
  return {id:scene.id,title:scene.title,status:'visited',decision:{sequence:event.sequence,choice:choice.id,label:choice.label,reason:event.reason,confidence:event.confidence,assistance:event.assistance,before:{...event.before},after:{...event.after},effects:effects(event.sequence)}};
 });
 const current=scenes.get(state.node)!;
 nodes.push({id:current.id,title:current.title,status:state.finished?'completed':'current',decision:null});
 return {scenario:state.scenario,version:state.version,finished:state.finished,current:state.node,nodes,
  edges:state.events.map((event,index)=>({from:event.node,to:nodes[index+1].id,sequence:event.sequence})),
  choices:learnerView(scenario,commands).choices};
}

/** Retrospective facts, never a rubric score, validated competency or promotion verdict. */
export function debrief(scenario:Scenario,commands:Command[]) {
 const state=replay(scenario,commands);
 if(!state.finished)throw Error('ATTEMPT_NOT_FINISHED');
 const path=journey(scenario,commands);
 return {scenario:state.scenario,version:state.version,requiresReview:true as const,
  decisions:path.nodes.filter(node=>node.decision!==null),
  practiceActions:practiceActions(path),
  metrics:Object.entries(scenario.initial).map(([metric,before])=>({metric,before,after:state.metrics[metric],change:state.metrics[metric]-before})),
  // Effects whose condition was never reached have no observed outcome to report.
  observedEffects:path.nodes.flatMap(node=>node.decision?.effects??[]),
  assistance:{guided:state.events.filter(event=>event.assistance==='guided').length,independent:state.events.filter(event=>event.assistance==='independent').length}};
}

export type ExplorationInput={forkSequence:number;commands:Command[]};
/** No repository writes: preserve the evaluated attempt and its immutable prefix.
 * Explicit server policy must permit post-attempt exploration. Caller authorizes it.
 */
export function explore(scenario:Scenario,original:Command[],input:ExplorationInput,allowed:boolean) {
 if(!allowed)throw Error('EXPLORATION_FORBIDDEN');
 const baseline=replay(scenario,original);
 if(!baseline.finished)throw Error('ATTEMPT_NOT_FINISHED');
 if(!input||typeof input!=='object')throw Error('INVALID_EXPLORATION');
 if(!Number.isSafeInteger(input.forkSequence)||input.forkSequence<1||input.forkSequence>baseline.events.length)throw Error('INVALID_FORK');
 // Empty commands opens the authorized fork with its options, without revealing successors.
 if(!Array.isArray(input.commands)||input.commands.length>scenario.nodes.length)throw Error('INVALID_EXPLORATION');
 // Derive prefix from unique committed events, not possibly duplicated retry commands.
 const clean=(event:Command):Command=>({requestId:event.requestId,node:event.node,choice:event.choice,reason:event.reason,confidence:event.confidence,assistance:event.assistance});
 const commands=baseline.events.slice(0,input.forkSequence-1).map(clean);
 let alternative=replay(scenario,commands);
 const ids=new Set(baseline.events.map(event=>event.requestId));
 for(const command of input.commands){
  if(!command||typeof command!=='object')throw Error('INVALID_EXPLORATION');
  if(ids.has(command.requestId))throw Error('EXPLORATION_REQUEST_REUSED');
  ids.add(command.requestId);
  // Incremental: one engine step per command instead of a full prefix replay.
  alternative=advance(scenario,alternative,command);commands.push(clean(command));
 }
 if(input.commands.length&&input.commands[0].choice===baseline.events[input.forkSequence-1].choice)throw Error('UNCHANGED_FORK');
 const comparison=alternative.finished?Object.keys(baseline.metrics).map(metric=>{
  const difference=alternative.metrics[metric]-baseline.metrics[metric];
  if(!Number.isFinite(difference))throw Error('EXPLORATION_OVERFLOW');
  return {metric,original:baseline.metrics[metric],alternative:alternative.metrics[metric],difference};
 }):null;
 return {kind:'exploration' as const,grantsIndependentEvidence:false as const,forkSequence:input.forkSequence,
  journey:journey(scenario,commands),
  // Comparing end outcomes against an incomplete branch would imply equivalence.
  comparison};
}
