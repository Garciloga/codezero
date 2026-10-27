import {companyName, replay, validateScenario, type Command, type Metrics, type Scenario} from './engine.ts';
import {compareSavedAttempts} from './saved-comparison.ts';
import {COMPETENCIES, type CompetencyKey} from '../competency-matrix.ts';
import {ROLE_WORKFLOWS} from '../career-role-workflows.ts';
import {debrief} from './retrospective.ts';

/** Server-only editorial data. Never serialize this definition to a learner.
 * This adapter adds research and review; all narrative transitions still use engine.ts.
 */
export type F1Criterion={id:string;competencies:CompetencyKey[];instruction:string};
export type F1Case={
 scenario:Scenario;caseFamily:string;difficulty:string;rubricVersion:string;
 roles:(keyof typeof ROLE_WORKFLOWS)[];objectives:string[];context:string;
 actors:{id:string;name:string;interest:string;resource:string}[];
 resources:Record<string,number>;
 information:{id:string;title:string;content:string;actor:string;at:string[];cost:number}[];
 rules:{node:string;choice:string;requires:string[];spend:Record<string,number>}[];
 rubric:{node:string;criteria:F1Criterion[];reflection:string;recovery:string;review:string}[];
 metricBounds:Record<string,{min:number;max:number}>;
 deliverable:string;
};
export type F1Reasoning={usedInformation:string[];assumptions:string;rejectedAlternative:string;opportunityCost:string;expectedOutcome:string;verification:string};
export type F1Action=
 |{kind:'consult';requestId:string;node:string;information:string}
 |{kind:'decide';command:Command;reasoning:F1Reasoning};
export type F1Envelope={scenarioId:string;scenarioVersion:number;rubricVersion:string;difficulty:string;company:string;actions:F1Action[]};
const identifier=(v:unknown):v is string=>typeof v==='string'&&/^[a-zA-Z0-9_-]{1,100}$/.test(v)&&!['constructor','prototype','__proto__'].includes(v);
const text=(v:unknown):v is string=>typeof v==='string'&&v.trim().length>0&&v.length<=16000;
function requireThat(ok:unknown,error:string):asserts ok{if(!ok)throw Error(error);}
const unique=(values:string[])=>new Set(values).size===values.length;
const own=(value:object,key:string)=>Object.hasOwn(value,key);

/** Bounded editorial validator, including complete decision/rubric coverage.
 * Mechanical validity does not establish psychometric calibration or publication.
 */
export function validateF1Case(c:F1Case){
 requireThat(c&&c.scenario,'INVALID_F1_CASE');validateScenario(c.scenario);
 requireThat(c.scenario.nodes.length<=100&&[c.caseFamily,c.difficulty,c.rubricVersion].every(identifier),'INVALID_F1_CASE');
 requireThat(Array.isArray(c.roles)&&c.roles.length>0&&unique(c.roles)&&c.roles.every(k=>own(ROLE_WORKFLOWS,k)),'INVALID_F1_ROLES');
 requireThat(Array.isArray(c.objectives)&&c.objectives.length>0&&c.objectives.length<=20&&c.objectives.every(text)&&text(c.context)&&text(c.deliverable),'INVALID_F1_CONTENT');
 requireThat(c.resources&&typeof c.resources==='object'&&!Array.isArray(c.resources)&&Object.keys(c.resources).length<=32&&Object.entries(c.resources).every(([k,v])=>identifier(k)&&Number.isSafeInteger(v)&&v>=0&&v<=10000),'INVALID_F1_RESOURCES');
 requireThat(Array.isArray(c.actors)&&c.actors.length>0&&c.actors.length<=16&&c.actors.every(a=>a&&identifier(a.id)&&text(a.name)&&text(a.interest)&&own(c.resources,a.resource))&&unique(c.actors.map(a=>a.id)),'INVALID_F1_ACTORS');
 const scenes=new Map(c.scenario.nodes.map(n=>[n.id,n]));
 requireThat(Array.isArray(c.information)&&c.information.length<=64&&c.information.every(i=>i&&identifier(i.id)&&text(i.title)&&text(i.content)&&c.actors.some(a=>a.id===i.actor)&&Array.isArray(i.at)&&i.at.length>0&&unique(i.at)&&i.at.every(n=>scenes.has(n)&&!scenes.get(n)!.terminal)&&Number.isSafeInteger(i.cost)&&i.cost>=0)&&unique(c.information.map(i=>i.id)),'INVALID_F1_INFORMATION');
 const decisions=c.scenario.nodes.filter(n=>!n.terminal);
 requireThat(Array.isArray(c.rules)&&c.rules.length===decisions.reduce((n,s)=>n+s.choices.length,0)&&unique(c.rules.map(r=>JSON.stringify([r?.node,r?.choice]))),'INVALID_F1_RULES');
 for(const r of c.rules){
  requireThat(r&&scenes.get(r.node)?.choices.some(o=>o.id===r.choice)&&Array.isArray(r.requires)&&unique(r.requires)&&r.requires.every(id=>c.information.some(i=>i.id===id)),'INVALID_F1_RULES');
  requireThat(r.spend&&typeof r.spend==='object'&&!Array.isArray(r.spend)&&Object.entries(r.spend).every(([k,v])=>own(c.resources,k)&&Number.isSafeInteger(v)&&v>=0),'INVALID_F1_RULES');
 }
 requireThat(Array.isArray(c.rubric)&&c.rubric.length===decisions.length&&unique(c.rubric.map(r=>r?.node)),'INVALID_F1_RUBRIC');
 for(const r of c.rubric){
  requireThat(r&&decisions.some(n=>n.id===r.node)&&[r.reflection,r.recovery,r.review].every(text)&&Array.isArray(r.criteria)&&r.criteria.length>0&&r.criteria.length<=8&&unique(r.criteria.map(k=>k?.id)),'INVALID_F1_RUBRIC');
  for(const k of r.criteria)requireThat(k&&identifier(k.id)&&text(k.instruction)&&Array.isArray(k.competencies)&&k.competencies.length>0&&k.competencies.length<=3&&unique(k.competencies)&&k.competencies.every(key=>own(COMPETENCIES,key)),'INVALID_F1_RUBRIC');
 }
 requireThat(c.metricBounds&&typeof c.metricBounds==='object'&&!Array.isArray(c.metricBounds)&&Object.entries(c.metricBounds).every(([k,b])=>own(c.scenario.initial,k)&&b&&Number.isFinite(b.min)&&Number.isFinite(b.max)&&b.min<=c.scenario.initial[k]&&b.max>=c.scenario.initial[k]),'INVALID_F1_BOUNDS');
}

/** Semantic fingerprint for retries, independent of JSON property insertion order. */
function fingerprint(a:F1Action){
 if(a.kind==='consult')return JSON.stringify([a.kind,a.requestId,a.node,a.information]);
 const d=a.command,r=a.reasoning;
 return JSON.stringify([a.kind,d.requestId,d.node,d.choice,d.reason,d.confidence,d.assistance,r.usedInformation,r.assumptions,r.rejectedAlternative,r.opportunityCost,r.expectedOutcome,r.verification]);
}
const actionId=(a:F1Action)=>a.kind==='consult'?a.requestId:a.command.requestId;
function validAction(a:F1Action){
 requireThat(a&&['consult','decide'].includes(a.kind),'INVALID_F1_ACTION');
 if(a.kind==='consult'){requireThat(identifier(a.requestId)&&identifier(a.node)&&identifier(a.information),'INVALID_F1_ACTION');return;}
 requireThat(a.command&&a.reasoning,'INVALID_F1_ACTION');
 const r=a.reasoning;
 requireThat(Array.isArray(r.usedInformation)&&r.usedInformation.length<=64&&unique(r.usedInformation)&&r.usedInformation.every(identifier)&&[r.assumptions,r.rejectedAlternative,r.opportunityCost,r.expectedOutcome,r.verification].every(v=>text(v)&&v.length<=4000),'INVALID_F1_REASONING');
 requireThat(identifier(a.command.requestId),'INVALID_F1_ACTION');
}
/** Shared semantic identity for an authorized campaign log; no derived scores. */
export function f1ActionIdentity(action:F1Action){
 validAction(action);
 return {requestId:actionId(action),fingerprint:fingerprint(action)};
}
export function replayF1(c:F1Case,input:F1Envelope){
 validateF1Case(c);
 requireThat(input&&input.scenarioId===c.scenario.id&&input.scenarioVersion===c.scenario.version&&input.rubricVersion===c.rubricVersion&&input.difficulty===c.difficulty,'F1_VERSION_MISMATCH');
 const company=companyName(input.company);
 requireThat(Array.isArray(input.actions)&&input.actions.length<=256,'F1_ACTION_LIMIT');
 const resources={...c.resources},known=new Set<string>(),seen=new Map<string,string>(),commands:Command[]=[];
 const timeline:{actionSequence:number;kind:F1Action['kind'];node:string;before:Metrics;after:Metrics;resourcesBefore:Metrics;resourcesAfter:Metrics;information?:string;decisionSequence?:number;knownInformation?:string[];reasoning?:F1Reasoning}[]=[];
 let state=replay(c.scenario,commands);
 const spend=(cost:Record<string,number>)=>{
  requireThat(Object.entries(cost).every(([k,v])=>resources[k]>=v),'F1_RESOURCE_EXHAUSTED');
  for(const [k,v]of Object.entries(cost))resources[k]-=v;
 };
 for(const a of input.actions){
  const {requestId:key,fingerprint:print}=f1ActionIdentity(a);
  if(seen.has(key)){requireThat(seen.get(key)===print,'IDEMPOTENCY_CONFLICT');continue;}
  const node=a.kind==='consult'?a.node:a.command.node;
  requireThat(!state.finished&&node===state.node,'STALE_DECISION');
  const before={...state.metrics},resourcesBefore={...resources};
  if(a.kind==='consult'){
   const info=c.information.find(i=>i.id===a.information&&i.at.includes(node));
   requireThat(info,'F1_INFORMATION_UNAVAILABLE');requireThat(!known.has(info.id),'F1_INFORMATION_ALREADY_KNOWN');
   const actor=c.actors.find(actor=>actor.id===info.actor)!;spend({[actor.resource]:info.cost});known.add(info.id);
   timeline.push({actionSequence:timeline.length+1,kind:a.kind,node,before,after:{...state.metrics},resourcesBefore,resourcesAfter:{...resources},information:info.id});
  }else{
   const rule=c.rules.find(r=>r.node===node&&r.choice===a.command.choice);
   requireThat(rule,'INVALID_TRANSITION');requireThat(rule.requires.every(id=>known.has(id)),'F1_INFORMATION_REQUIRED');
   requireThat(a.reasoning.usedInformation.every(id=>known.has(id)),'F1_UNCONSULTED_INFORMATION');
   const scene=c.scenario.nodes.find(n=>n.id===node)!;
   requireThat(scene.choices.some(o=>o.id===a.reasoning.rejectedAlternative&&o.id!==a.command.choice),'F1_INVALID_ALTERNATIVE');
   spend(rule.spend);commands.push({...a.command});state=replay(c.scenario,commands);
   requireThat(Object.entries(c.metricBounds).every(([k,b])=>state.metrics[k]>=b.min&&state.metrics[k]<=b.max),'F1_METRIC_BOUND');
   timeline.push({actionSequence:timeline.length+1,kind:a.kind,node,before,after:{...state.metrics},resourcesBefore,resourcesAfter:{...resources},decisionSequence:state.events.length,knownInformation:[...known],reasoning:structuredClone(a.reasoning)});
  }
  seen.set(key,print);
 }
 return {company,state,resources,knownInformation:[...known],timeline};
}

/** Explicit allow-list: no rubric, future scenes, requirements or pending effects. */
export function viewF1(c:F1Case,input:F1Envelope){
 const result=replayF1(c,input),scene=c.scenario.nodes.find(n=>n.id===result.state.node)!;
 const known=new Set(result.knownInformation);
 return {scenario:c.scenario.id,version:c.scenario.version,difficulty:c.difficulty,company:result.company,
  finished:result.state.finished,node:scene.id,title:scene.title,context:c.context,objectives:[...c.objectives],metrics:{...result.state.metrics},resources:{...result.resources},
  actors:c.actors.map(a=>({id:a.id,name:a.name,interest:a.interest,resource:a.resource})),
  information:c.information.filter(i=>known.has(i.id)).map(i=>({id:i.id,title:i.title,content:i.content})),
  consultable:result.state.finished?[]:c.information.filter(i=>i.at.includes(scene.id)&&!known.has(i.id)).map(i=>({id:i.id,title:i.title,actor:i.actor,cost:i.cost})),
  choices:scene.choices.filter(o=>{const r=c.rules.find(r=>r.node===scene.id&&r.choice===o.id)!;return r.requires.every(id=>known.has(id))&&Object.entries(r.spend).every(([k,v])=>result.resources[k]>=v);}).map(o=>({id:o.id,label:o.label}))};
}

/** Human-review packet, available only after completion and service authorization.
 * Text is preserved for judgment; keyword matching is never a competency score.
 */
export function debriefF1(c:F1Case,input:F1Envelope){
 const result=replayF1(c,input);requireThat(result.state.finished,'ATTEMPT_NOT_FINISHED');
 return {scenario:c.scenario.id,version:c.scenario.version,rubricVersion:c.rubricVersion,difficulty:c.difficulty,
  requiresReview:true as const,grantsValidatedCompetency:false as const,caseFamily:c.caseFamily,deliverable:c.deliverable,
  observedEffects:debrief(c.scenario,result.state.events).observedEffects,
  decisions:result.timeline.filter(t=>t.kind==='decide').map(t=>({
   ...t,decision:{...result.state.events[t.decisionSequence!-1]},criteria:structuredClone(c.rubric.find(r=>r.node===t.node)!),reviewState:'pending_human_review' as const,
   confidenceIsCompetency:false as const,
  })),resources:{...result.resources}};
}

export type F1Review={requestId:string;decisionSequence:number;criterion:string;outcome:'supported'|'needs_revision'|'insufficient_evidence';comment:string;supersedes:string|null};
/** Append-only editorial judgment, supplied by an authorized human reviewer.
 * This is a pure validator/projection, not an authorization or persistence boundary.
 * Corrections point to the current prior review; original observations stay intact.
 */
export function reviewF1(c:F1Case,input:F1Envelope,reviews:F1Review[]){
 const packet=debriefF1(c,input);
 requireThat(Array.isArray(reviews)&&reviews.length<=1024,'INVALID_F1_REVIEW');
 const seen=new Map<string,string>(),current=new Map<string,F1Review>(),history:F1Review[]=[];
 for(const r of reviews){
  requireThat(r&&identifier(r.requestId)&&Number.isSafeInteger(r.decisionSequence)&&identifier(r.criterion)&&['supported','needs_revision','insufficient_evidence'].includes(r.outcome)&&text(r.comment)&&r.comment.length<=4000&&(r.supersedes===null||identifier(r.supersedes)),'INVALID_F1_REVIEW');
  const print=JSON.stringify([r.decisionSequence,r.criterion,r.outcome,r.comment,r.supersedes]);
  if(seen.has(r.requestId)){requireThat(seen.get(r.requestId)===print,'IDEMPOTENCY_CONFLICT');continue;}
  const decision=packet.decisions.find(d=>d.decisionSequence===r.decisionSequence);
  requireThat(decision?.criteria.criteria.some(k=>k.id===r.criterion),'F1_REVIEW_SOURCE_MISMATCH');
  const key=JSON.stringify([r.decisionSequence,r.criterion]),old=current.get(key);
  requireThat((old?.requestId??null)===r.supersedes,'F1_REVIEW_CONFLICT');
  const copy={...r};history.push(copy);current.set(key,copy);seen.set(r.requestId,print);
 }
 return {scenario:packet.scenario,version:packet.version,rubricVersion:packet.rubricVersion,
  history:structuredClone(history),criteria:packet.decisions.flatMap(d=>d.criteria.criteria.map(k=>({
   decisionSequence:d.decisionSequence!,criterion:k.id,competencies:[...k.competencies],
   review:structuredClone(current.get(JSON.stringify([d.decisionSequence,k.id]))??null),
  }))),grantsValidatedCompetency:false as const};
}

/** Pure comparison; the service must authorize BOTH records and their revisions.
 * Cross-case/difficulty/rubric equivalence has deliberately not been invented.
 */
export function compareF1(c:F1Case,left:{id:string;revision:number;attempt:F1Envelope},right:{id:string;revision:number;attempt:F1Envelope}){
 const a=replayF1(c,left.attempt),b=replayF1(c,right.attempt);
 const source=(v:typeof left,r:typeof a)=>({id:v.id,revision:v.revision,scenarioId:c.scenario.id,scenarioVersion:c.scenario.version,commands:r.state.events});
 const comparison=compareSavedAttempts(c.scenario,source(left,a),source(right,b));
 return {...comparison,rubricVersion:c.rubricVersion,difficulty:c.difficulty,caseFamily:c.caseFamily,
  research:{left:structuredClone(a.timeline),right:structuredClone(b.timeline)},resources:{left:{...a.resources},right:{...b.resources}}};
}

export type F1Replay=ReturnType<typeof replayF1>;
export type F1View=ReturnType<typeof viewF1>;
export type F1Debrief=ReturnType<typeof debriefF1>;
export type F1Comparison=ReturnType<typeof compareF1>;
export type F1ReviewProjection=ReturnType<typeof reviewF1>;
