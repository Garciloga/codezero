import {replayF1,validateF1Case,viewF1,type F1Case,type F1Envelope,type F1Replay,type F1Action} from './f1-professional-simulation.ts';

export type F1AuditIssue={node:string;code:'dead_end'|'unexecutable_choice';choice:string|null;reason:string|null};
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
export function auditF1Scenario(c:F1Case,maxStates=500){
 validateF1Case(c);
 if(!Number.isSafeInteger(maxStates)||maxStates<1||maxStates>2000)throw Error('INVALID_F1_AUDIT_LIMIT');
 const initial:F1Envelope={scenarioId:c.scenario.id,scenarioVersion:c.scenario.version,rubricVersion:c.rubricVersion,difficulty:c.difficulty,company:'Auditoría interna',actions:[]};
 const queue:{input:F1Envelope;result:F1Replay}[]=[{input:initial,result:replayF1(c,initial)}];
 const visited=new Set([stateKey(queue[0].result)]),issues:F1AuditIssue[]=[],issueKeys=new Set<string>();
 let limitReached=false,terminalStates=0,processedStates=0;
 const report=(issue:F1AuditIssue)=>{
  const key=JSON.stringify(issue);
  if(!issueKeys.has(key)&&issues.length<100){issueKeys.add(key);issues.push(issue);}
 };
 outer:for(let cursor=0;cursor<queue.length;cursor++){
  const {input,result}=queue[cursor];processedStates++;
  if(result.state.finished){terminalStates++;continue;}
  const view=viewF1(c,input),candidates:{action:F1Action;choice:string|null}[]=[];
  for(const info of view.consultable){
   const actor=c.actors.find(a=>a.id===info.actor)!;
   if(result.resources[actor.resource]>=info.cost)candidates.push({choice:null,action:{kind:'consult',requestId:'audit-consult-'+info.id,node:view.node,information:info.id}});
  }
  const scene=c.scenario.nodes.find(n=>n.id===view.node)!;
  for(const choice of view.choices){
   const rejected=scene.choices.find(o=>o.id!==choice.id);
   // Structured reasoning currently requires an actual alternative. Detect
   // single-option scenes accepted by the lower-level mechanical validator.
   if(!rejected){report({node:view.node,choice:choice.id,code:'unexecutable_choice',reason:'F1_INVALID_ALTERNATIVE'});continue;}
   candidates.push({choice:choice.id,action:{kind:'decide',command:{requestId:'audit-decision-'+result.state.events.length,node:view.node,choice:choice.id,reason:'Comando sintético de auditoría, sin evaluación profesional.',confidence:50,assistance:'independent'},reasoning:{
    usedInformation:[],assumptions:'Supuesto sintético de auditoría.',rejectedAlternative:rejected.id,opportunityCost:'Coste sintético de auditoría.',expectedOutcome:'Resultado sintético sin evidencia.',verification:'Comprobación sintética sin revisión humana.',
   }}});
  }
  let executable=0;
  for(const candidate of candidates){
   const next={...input,actions:[...input.actions,candidate.action]};
   let result:F1Replay;
   try{result=replayF1(c,next);}catch(error){
    if(candidate.choice!==null)report({node:view.node,choice:candidate.choice,code:'unexecutable_choice',reason:error instanceof Error?error.message:'UNKNOWN_ERROR'});
    continue;
   }
   executable++;const key=stateKey(result);
   if(visited.has(key))continue;
   if(visited.size===maxStates){limitReached=true;break outer;}
   visited.add(key);queue.push({input:next,result});
  }
  if(executable===0)report({node:view.node,choice:null,code:'dead_end',reason:null});
 }
 return {scenario:c.scenario.id,version:c.scenario.version,rubricVersion:c.rubricVersion,difficulty:c.difficulty,
  status:issues.length?'invalid' as const:limitReached?'incomplete' as const:'complete' as const,
  maxStates,visitedStates:visited.size,processedStates,terminalStates,limitReached,issues,
  // Mechanical reachability says nothing about rubric calibration or job readiness.
  requiresProfessionalReview:true as const,grantsIndependentEvidence:false as const};
}
export type F1ScenarioAudit=ReturnType<typeof auditF1Scenario>;
