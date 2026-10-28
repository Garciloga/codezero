import {attemptListCursor,type AttemptListPage,type PersonalAttempts} from './attempt-list.ts';
import {feedbackCursor,type AcademicFeedback} from './academic-feedback.ts';
import {companyName,decide,learnerView,replay,validateScenario,type Command,type Scenario} from './engine.ts';
import {journey,debrief,explore,type ExplorationInput} from './retrospective.ts';
import {comparisonSnapshot} from './comparison-snapshot.ts';
import {proposeDecisionEvidence,type EvidenceMapping} from './evidence-candidates.ts';
import {decodeAcademicEvidence,type AcademicEvidenceInput,type AcademicEvidenceReceipt} from './academic-evidence.ts';

/** Server orchestration only. The adapter resolves Actor from a verified session,
 * access from live memberships, and immutable scenarios from a trusted registry.
 * Never construct these dependencies from request JSON. */
export type Actor = {id:string;active:boolean};
export type Attempt = {id:string;ownerId:string;organizationId:string|null;scenarioId:string;scenarioVersion:number;company:string;revision:number;commands:Command[]};
export type Access = {read:boolean;decide:boolean;configure:boolean};
export interface AttemptRepository {
 read(id:string):Promise<Attempt|null>;
 /** Must be atomic INSERT IF ABSENT; true only when inserted. */
 insert(attempt:Attempt):Promise<boolean>;
 /** Atomic UPDATE WHERE revision=expected. Never last-write-wins. */
 compareAndSwap(id:string,expected:number,next:Attempt):Promise<boolean>;
}
export interface Dependencies {
 repository:AttemptRepository;
 /** Recheck current organization membership and active team scope on every call. */
 access(actor:Actor,attempt:Attempt):Promise<Access>;
 scenario(id:string,version:number):Promise<Scenario|null>;
 /** Trusted scenario policy. Default deny, never bind this to client JSON. */
 allowExploration?(actor:Actor,attempt:Attempt):Promise<boolean>;
 /** Trusted correspondence only; no mapping means no evidence proposal. */
 evidenceMapping?(id:string,version:number):Promise<EvidenceMapping|null>;
 submitEvidence?(actor:Actor,attempt:Attempt,input:AcademicEvidenceInput):Promise<AcademicEvidenceReceipt>;
 listAttempts?(actor:Actor,before:string|null):Promise<AttemptListPage>;
 readFeedback?(actor:Actor,attempt:Attempt,before:string|null):Promise<AcademicFeedback|null>;
 readEvidence?(actor:Actor,attempt:Attempt):Promise<AcademicEvidenceReceipt|null>;
}
export function attemptService(deps:Dependencies){
 const active=(actor:Actor)=>{if(typeof actor?.id!=='string'||!actor.id||actor.active!==true)throw Error('FORBIDDEN');};
 async function load(actor:Actor,id:string){
  active(actor);
  const actorId=actor.id;
  const attempt=await deps.repository.read(id);if(!attempt)throw Error('NOT_FOUND');
  const firstAccess=await deps.access(actor,attempt);
  if(firstAccess?.read!==true)throw Error('NOT_FOUND');
  active(actor);if(actor.id!==actorId)throw Error('FORBIDDEN');
  const fingerprint=comparisonSnapshot(attempt);
  const scenario=await deps.scenario(attempt.scenarioId,attempt.scenarioVersion);
  if(!scenario||scenario.id!==attempt.scenarioId||scenario.version!==attempt.scenarioVersion)throw Error('SCENARIO_UNAVAILABLE');
  // A structurally corrupt registry entry fails closed as a contract error,
  // instead of surfacing an engine TypeError from replay/learnerView.
  try{validateScenario(scenario);}catch{throw Error('SCENARIO_UNAVAILABLE');}
  // Scenario lookup may await a remote registry while membership is revoked.
  // Revalidate live read rights after that await, not only before it.
  active(actor);if(actor.id!==actorId)throw Error('FORBIDDEN');
  const access=await deps.access(actor,attempt);
  if(access?.read!==true)throw Error('NOT_FOUND');
  active(actor);if(actor.id!==actorId)throw Error('FORBIDDEN');
  if(comparisonSnapshot(attempt)!==fingerprint)throw Error('REVISION_CONFLICT');
  return {attempt,access,scenario};
 }
 const view=(attempt:Attempt,scenario:Scenario)=>({id:attempt.id,company:attempt.company,organizationId:attempt.organizationId,revision:attempt.revision,...learnerView(scenario,attempt.commands)});
 return {
  async start(actor:Actor,input:{id:string;organizationId:string|null;scenarioId:string;scenarioVersion:number;company:unknown}){
   active(actor);
   if(!/^[a-zA-Z0-9_-]{1,100}$/.test(input.id))throw Error('INVALID_ID');
   const attempt:Attempt={id:input.id,ownerId:actor.id,organizationId:input.organizationId,scenarioId:input.scenarioId,scenarioVersion:input.scenarioVersion,company:companyName(input.company),revision:0,commands:[]};
   const access=await deps.access(actor,attempt);
   if(access?.read!==true||access.decide!==true||access.configure!==true)throw Error('FORBIDDEN');
   active(actor);if(actor.id!==attempt.ownerId)throw Error('FORBIDDEN');
   const scenario=await deps.scenario(input.scenarioId,input.scenarioVersion);
   if(!scenario||scenario.id!==input.scenarioId||scenario.version!==input.scenarioVersion)throw Error('SCENARIO_UNAVAILABLE');
   validateScenario(scenario);
   // Avoid INSERT after async scenario resolution with stale actor permissions.
   active(actor);if(actor.id!==attempt.ownerId)throw Error('FORBIDDEN');
   const finalAccess=await deps.access(actor,attempt);
   if(finalAccess?.read!==true||finalAccess.decide!==true||finalAccess.configure!==true)throw Error('FORBIDDEN');
   active(actor);if(actor.id!==attempt.ownerId)throw Error('FORBIDDEN');
   if(!await deps.repository.insert(attempt))throw Error('ATTEMPT_EXISTS');
   return view(attempt,scenario);
  },
  async attempts(actor:Actor,before:string|null=null):Promise<PersonalAttempts>{
   active(actor);
   if(before!==null&&!attemptListCursor(before))throw Error('INVALID_ATTEMPT_CURSOR');
   if(!deps.listAttempts)throw Error('ATTEMPT_LIST_UNAVAILABLE');
   const page=await deps.listAttempts(actor,before);
   const attempts=await Promise.all(page.attempts.map(async item=>{
    const scenario=await deps.scenario(item.scenarioId,item.scenarioVersion);
    return {...item,available:!!scenario&&scenario.id===item.scenarioId&&scenario.version===item.scenarioVersion};
   }));
   return {...page,attempts};
  },
  async resume(actor:Actor,id:string){const {attempt,scenario}=await load(actor,id);return view(attempt,scenario);},
  async submit(actor:Actor,id:string,expectedRevision:number,command:Command){
   const {attempt,access,scenario}=await load(actor,id);if(!access.decide)throw Error('FORBIDDEN');
   const nextState=decide(scenario,attempt.commands,command);
   // Matching replay returns the currently committed projection even on a stale retry.
   if(nextState.events.length===attempt.commands.length)return view(attempt,scenario);
   if(!Number.isSafeInteger(expectedRevision)||attempt.revision!==expectedRevision)throw Error('REVISION_CONFLICT');
   const event=nextState.events.at(-1)!;
   const clean:Command={requestId:event.requestId,node:event.node,choice:event.choice,reason:event.reason,confidence:event.confidence,assistance:event.assistance};
   const next={...attempt,revision:attempt.revision+1,commands:[...attempt.commands,clean]};
   if(!await deps.repository.compareAndSwap(id,attempt.revision,next))throw Error('REVISION_CONFLICT');
   return view(next,scenario);
  },
  async rename(actor:Actor,id:string,expectedRevision:number,name:unknown){
   const {attempt,access,scenario}=await load(actor,id);if(!access.configure)throw Error('FORBIDDEN');
   if(!Number.isSafeInteger(expectedRevision)||attempt.revision!==expectedRevision)throw Error('REVISION_CONFLICT');
   const next={...attempt,company:companyName(name),revision:attempt.revision+1};
   if(!await deps.repository.compareAndSwap(id,attempt.revision,next))throw Error('REVISION_CONFLICT');
   return view(next,scenario);
  },
  async history(actor:Actor,id:string){
   const {attempt,scenario}=await load(actor,id);
   // Visited decisions only, never pending consequences or the full scenario graph.
   return {id:attempt.id,revision:attempt.revision,events:replay(scenario,attempt.commands).events};
  },
  async journey(actor:Actor,id:string){
   const {attempt,scenario}=await load(actor,id);
   return {id:attempt.id,revision:attempt.revision,company:attempt.company,...journey(scenario,attempt.commands)};
  },
  async debrief(actor:Actor,id:string){
   const {attempt,scenario}=await load(actor,id);
   return {id:attempt.id,revision:attempt.revision,...debrief(scenario,attempt.commands)};
  },
  async evidenceCandidates(actor:Actor,id:string,expectedRevision:number){
   const {attempt,scenario}=await load(actor,id);
   if(!Number.isSafeInteger(expectedRevision)||attempt.revision!==expectedRevision)throw Error('REVISION_CONFLICT');
   const mapping=await deps.evidenceMapping?.(attempt.scenarioId,attempt.scenarioVersion);
   if(!mapping)throw Error('EVIDENCE_MAPPING_UNAVAILABLE');
   return proposeDecisionEvidence(attempt,scenario,mapping);
  },
  async feedback(actor:Actor,id:string,before:string|null=null){
   const {attempt,scenario}=await load(actor,id);
   if(attempt.ownerId!==actor.id||attempt.organizationId!==null)throw Error('FORBIDDEN');
   if(!replay(scenario,attempt.commands).finished)throw Error('ATTEMPT_NOT_FINISHED');
   if(before!==null&&!feedbackCursor(before))throw Error('INVALID_FEEDBACK_CURSOR');
   if(!deps.readFeedback)throw Error('ACADEMIC_SUBMISSION_UNAVAILABLE');
   return {id:attempt.id,revision:attempt.revision,feedback:await deps.readFeedback(actor,attempt,before)};
  },
  async submission(actor:Actor,id:string){
   const {attempt,scenario}=await load(actor,id);
   if(attempt.ownerId!==actor.id||attempt.organizationId!==null)throw Error('FORBIDDEN');
   if(!replay(scenario,attempt.commands).finished)throw Error('ATTEMPT_NOT_FINISHED');
   if(!deps.readEvidence)throw Error('ACADEMIC_SUBMISSION_UNAVAILABLE');
   return {id:attempt.id,revision:attempt.revision,receipt:await deps.readEvidence(actor,attempt)};
  },
  async submitEvidence(actor:Actor,id:string,expectedRevision:number,input:AcademicEvidenceInput){
   const {attempt,access,scenario}=await load(actor,id);
   if(!access.decide||attempt.ownerId!==actor.id||attempt.organizationId!==null)throw Error('FORBIDDEN');
   if(!Number.isSafeInteger(expectedRevision)||attempt.revision!==expectedRevision)throw Error('REVISION_CONFLICT');
   const clean=decodeAcademicEvidence(input);if(!clean)throw Error('INVALID_EVIDENCE_SUBMISSION');
   if(!replay(scenario,attempt.commands).finished)throw Error('ATTEMPT_NOT_FINISHED');
   if(!deps.submitEvidence)throw Error('ACADEMIC_SUBMISSION_UNAVAILABLE');
   return deps.submitEvidence(actor,attempt,clean);
  },
  async explore(actor:Actor,id:string,input:ExplorationInput){
   // The original route returns free-text reasons: authorize both before and
   // after the async policy, even when the store reuses mutable row objects.
   if(actor?.active!==true||!actor.id)throw Error('FORBIDDEN');
   const actorId=actor.id;
   const {attempt,access,scenario}=await load(actor,id);
   if(actor.active!==true||actor.id!==actorId)throw Error('FORBIDDEN');
   if(access.read!==true||access.decide!==true)throw Error('FORBIDDEN');
   const snapshot=comparisonSnapshot(attempt);
   const policy=deps.allowExploration;
   if(!policy||(await policy(actor,attempt))!==true)throw Error('EXPLORATION_FORBIDDEN');
   if(actor.active!==true||actor.id!==actorId)throw Error('FORBIDDEN');
   const current=await deps.repository.read(id);
   if(!current||current.id!==attempt.id||current.ownerId!==attempt.ownerId||
      current.organizationId!==attempt.organizationId)throw Error('NOT_FOUND');
   const rights=await deps.access(actor,current);
   if(rights?.read!==true)throw Error('NOT_FOUND');
   if(rights.decide!==true)throw Error('FORBIDDEN');
   if(current.revision!==attempt.revision||comparisonSnapshot(current)!==snapshot)
    throw Error('REVISION_CONFLICT');
   if((await policy(actor,current))!==true)throw Error('EXPLORATION_FORBIDDEN');
   if(actor.active!==true||actor.id!==actorId)throw Error('FORBIDDEN');
   const finalRights=await deps.access(actor,current);
   if(finalRights?.read!==true)throw Error('NOT_FOUND');
   if(finalRights.decide!==true)throw Error('FORBIDDEN');
   if(actor.active!==true||actor.id!==actorId)throw Error('FORBIDDEN');
   if(current.id!==attempt.id||current.ownerId!==attempt.ownerId||
      current.organizationId!==attempt.organizationId||
      current.revision!==attempt.revision||comparisonSnapshot(current)!==snapshot)
    throw Error('REVISION_CONFLICT');
   // Snapshot/rechecks narrow races; only a transactional RLS adapter can close
   // database-level revocation windows. Keep the legacy exploration DTO.
   return {id:current.id,revision:current.revision,...explore(scenario,current.commands,input,true)};
  },
 };
}
