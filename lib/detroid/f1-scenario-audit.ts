import {replayF1,validateF1Case,viewF1,type F1Case,type F1Envelope,type F1Replay,type F1Action} from './f1-professional-simulation.ts';

export type F1AuditIssue={node:string;code:'dead_end'|'unexecutable_choice';choice:string|null;reason:string|null};
export type F1AuditOptions={partitionSize?:number;maxStates?:number};
// Compact traces keep synthetic text, timelines and replayed metrics out of the
// frontier. Processed traces are released; visited keys remain for exact dedup.
type AuditStep=[node:string,choice:string]|[node:string,information:string,kind:'consult'];
const sorted=(map:Record<string,number>)=>Object.keys(map).sort().map(key=>[key,map[key]]);
/** State equivalence for future transitions only, never for evidence/diversity.
 * Reasons, help and confidence do not change this deterministic simulator.
 * Keep pending effect order because finite arithmetic depends on addition order.
 */
function stateKey(result:F1Replay){
 return JSON.stringify([result.state.node,sorted(result.state.metrics),sorted(result.resources),[...result.knownInformation].sort(),
  result.state.pending.map(effect=>[effect.at,sorted(effect.delta)])]);
}

/** Internal editorial audit: synthesizes commands, never user evidence.
 * Explores consultations and exposed decisions, deduplicating future-equivalent
 * states. A finite budget is mandatory; incomplete never means publishable.
 */
function expandTrace(c:F1Case,trace:AuditStep[]):F1Envelope{
 return {scenarioId:c.scenario.id,scenarioVersion:c.scenario.version,rubricVersion:c.rubricVersion,difficulty:c.difficulty,company:'Auditoría interna',actions:trace.map((step,index):F1Action=>{
  if(step[2]==='consult')return {kind:'consult',requestId:'audit-consult-'+step[1],node:step[0],information:step[1]};
  const scene=c.scenario.nodes.find(n=>n.id===step[0])!,rejected=scene.choices.find(o=>o.id!==step[1])!;
  return {kind:'decide',command:{requestId:'audit-decision-'+index,node:step[0],choice:step[1],reason:'Comando sintético de auditoría, sin evaluación profesional.',confidence:50,assistance:'independent'},reasoning:{
   usedInformation:[],assumptions:'Supuesto sintético de auditoría.',rejectedAlternative:rejected.id,opportunityCost:'Coste sintético de auditoría.',expectedOutcome:'Resultado sintético sin evidencia.',verification:'Comprobación sintética sin revisión humana.',
  }};
 })};
}
function* runAudit(c:F1Case,maxStates:number,partitionSize:number){
 const initial=expandTrace(c,[]);
 const queue:(AuditStep[]|null)[]=[[]];
 const visited=new Set([stateKey(replayF1(c,initial))]),issues:F1AuditIssue[]=[],issueKeys=new Set<string>();
 let limitReached=false,terminalStates=0,processedStates=0,cursor=0,partition=0;
 const snapshot=(exhausted:boolean)=>({scenario:c.scenario.id,version:c.scenario.version,rubricVersion:c.rubricVersion,difficulty:c.difficulty,
  status:issues.length?'invalid' as const:exhausted?'complete' as const:'incomplete' as const,
  maxStates,visitedStates:visited.size,processedStates,terminalStates,limitReached,issues:issues.map(issue=>({...issue})),
  partition:++partition,frontierStates:queue.length-cursor+(limitReached?1:0),exhausted,
  requiresProfessionalReview:true as const,grantsIndependentEvidence:false as const});
 const report=(issue:F1AuditIssue)=>{
  const key=JSON.stringify(issue);
  if(!issueKeys.has(key)&&issues.length<100){issueKeys.add(key);issues.push(issue);}
 };
 outer:while(cursor<queue.length){
  const trace=queue[cursor]!;queue[cursor++]=null;
  const input=expandTrace(c,trace),result=replayF1(c,input);processedStates++;
  if(result.state.finished){
   terminalStates++;
   if(processedStates%partitionSize===0&&cursor<queue.length)yield snapshot(false);
   continue;
  }
  const view=viewF1(c,input),candidates:{step:AuditStep;choice:string|null}[]=[];
  for(const info of view.consultable){
   const actor=c.actors.find(a=>a.id===info.actor)!;
   if(result.resources[actor.resource]>=info.cost)candidates.push({choice:null,step:[view.node,info.id,'consult']});
  }
  const scene=c.scenario.nodes.find(n=>n.id===view.node)!;
  for(const choice of view.choices){
   const rejected=scene.choices.find(o=>o.id!==choice.id);
   // Structured reasoning currently requires an actual alternative. Detect
   // single-option scenes accepted by the lower-level mechanical validator.
   if(!rejected){report({node:view.node,choice:choice.id,code:'unexecutable_choice',reason:'F1_INVALID_ALTERNATIVE'});continue;}
   candidates.push({choice:choice.id,step:[view.node,choice.id]});
  }
  let executable=0;
  for(const candidate of candidates){
   const nextTrace=[...trace,candidate.step],next=expandTrace(c,nextTrace);
   let result:F1Replay;
   try{result=replayF1(c,next);}catch(error){
    if(candidate.choice!==null)report({node:view.node,choice:candidate.choice,code:'unexecutable_choice',reason:error instanceof Error?error.message:'UNKNOWN_ERROR'});
    continue;
   }
   executable++;const key=stateKey(result);
   if(visited.has(key))continue;
   if(visited.size===maxStates){limitReached=true;break outer;}
   visited.add(key);queue.push(nextTrace);
  }
  if(executable===0)report({node:view.node,choice:null,code:'dead_end',reason:null});
  // Yield only after all successors of a state were considered. The frontier
  // remains private and intact, unlike the final stop at the total-state cap.
  if(processedStates%partitionSize===0&&cursor<queue.length)yield snapshot(false);
 }
 yield snapshot(!limitReached&&cursor===queue.length);
}

/** Original synchronous contract and cap retained; traversal is shared. */
export function auditF1Scenario(c:F1Case,maxStates=500){
 validateF1Case(c);
 if(!Number.isSafeInteger(maxStates)||maxStates<1||maxStates>2000)throw Error('INVALID_F1_AUDIT_LIMIT');
 const snapshot=runAudit(c,maxStates,maxStates).next().value!;
 const {partition,frontierStates,exhausted,...result}=snapshot;
 return result;
}

/** Deterministic lazy partitions. The iterator retains an internal frontier,
 * pinned to an isolated definition snapshot taken at creation. Reports contain
 * no traces, solutions or mutable checkpoint supplied by a caller.
 * This is in-memory continuation, not durable storage or a publication gate.
 */
export function auditF1ScenarioPartitions(c:F1Case,options:F1AuditOptions={}){
 validateF1Case(c);
 if(!options||typeof options!=='object'||Array.isArray(options))throw Error('INVALID_F1_AUDIT_OPTIONS');
 const {partitionSize=250,maxStates=20000}=options;
 if(!Number.isSafeInteger(partitionSize)||partitionSize<1||partitionSize>2000||!Number.isSafeInteger(maxStates)||maxStates<1||maxStates>100000)throw Error('INVALID_F1_AUDIT_LIMIT');
 return runAudit(structuredClone(c),maxStates,partitionSize);
}
export type F1ScenarioAudit=ReturnType<typeof auditF1Scenario>;
export type F1ScenarioAuditPartition=NonNullable<ReturnType<typeof auditF1ScenarioPartitions> extends Generator<infer T>?T:never>;
