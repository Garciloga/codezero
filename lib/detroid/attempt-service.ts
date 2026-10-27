import {attemptListCursor,type AttemptListPage,type PersonalAttempts} from './attempt-list.ts';
import {feedbackCursor,type AcademicFeedback} from './academic-feedback.ts';
import {companyName,decide,learnerView,replay,validateScenario,type Command,type Scenario} from './engine.ts';
import {journey,debrief,explore,type ExplorationInput} from './retrospective.ts';
import {proposeDecisionEvidence,type EvidenceMapping} from './evidence-candidates.ts';
import {decodeAcademicEvidence,type AcademicEvidenceInput,type AcademicEvidenceReceipt} from './academic-evidence.ts';
import type {ComparisonSelection} from './private-comparison.ts';
import type {compareSavedAttempts} from './saved-comparison.ts';
import type {AcademicLifecycle} from './academic-lifecycle.ts';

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
 compareAttempts?(actor:Actor,input:ComparisonSelection):Promise<ReturnType<typeof compareSavedAttempts>>;
 readLifecycle?(actor:Actor,attempt:Attempt):Promise<AcademicLifecycle>;
}
export function attemptService(deps:Dependencies){
 const active=(actor:Actor)=>{if(!actor?.id||!actor.active)throw Error('FORBIDDEN');};
 async function load(actor:Actor,id:string){
  active(actor);const attempt=await deps.repository.read(id);if(!attempt)throw Error('NOT_FOUND');
  const access=await deps.access(actor,attempt);if(!access.read)throw Error('NOT_FOUND');
  const scenario=await deps.scenario(attempt.scenarioId,attempt.scenarioVersion);
  if(!scenario||scenario.id!==attempt.scenarioId||scenario.version!==attempt.scenarioVersion)throw Error('SCENARIO_UNAVAILABLE');
  return {attempt,access,scenario};
 }
 const view=(attempt:Attempt,scenario:Scenario)=>({id:attempt.id,company:attempt.company,organizationId:attempt.organizationId,revision:attempt.revision,...learnerView(scenario,attempt.commands)});
 return {
  async comparison(actor:Actor,input:ComparisonSelection){
   active(actor);
   if(!deps.compareAttempts)throw Error('COMPARISON_UNAVAILABLE');
   return deps.compareAttempts(actor,input);
  },
  async lifecycle(actor:Actor,id:string){
   const {attempt,scenario}=await load(actor,id);
   if(attempt.ownerId!==actor.id||attempt.organizationId!==null)throw Error('FORBIDDEN');
   if(!deps.readLifecycle)throw Error('ACADEMIC_SUBMISSION_UNAVAILABLE');
   const lifecycle=await deps.readLifecycle(actor,attempt);
   return {id:attempt.id,revision:attempt.revision,practice:replay(scenario,attempt.commands).finished?'finished' as const:'in_progress' as const,lifecycle};
  },
  async start(actor:Actor,input:{id:string;organizationId:string|null;scenarioId:string;scenarioVersion:number;company:unknown}){
   active(actor);
   if(!/^[a-zA-Z0-9_-]{1,100}$/.test(input.id))throw Error('INVALID_ID');
   const attempt:Attempt={id:input.id,ownerId:actor.id,organizationId:input.organizationId,scenarioId:input.scenarioId,scenarioVersion:input.scenarioVersion,company:companyName(input.company),revision:0,commands:[]};
   const access=await deps.access(actor,attempt);if(!access.read||!access.decide||!access.configure)throw Error('FORBIDDEN');
   const scenario=await deps.scenario(input.scenarioId,input.scenarioVersion);
   if(!scenario||scenario.id!==input.scenarioId||scenario.version!==input.scenarioVersion)throw Error('SCENARIO_UNAVAILABLE');
   validateScenario(scenario);
   if(!await deps.repository.insert(attempt)){
    // Lost start response: reuse only an identical, still-initial personal record.
    const saved=await deps.repository.read(attempt.id);
    if(!saved||saved.ownerId!==actor.id||saved.organizationId!==attempt.organizationId
     ||saved.scenarioId!==attempt.scenarioId||saved.scenarioVersion!==attempt.scenarioVersion
     ||saved.company!==attempt.company||saved.revision!==0||saved.commands.length!==0)throw Error('ATTEMPT_EXISTS');
    const current=await deps.access(actor,saved);
    if(!current.read||!current.decide||!current.configure)throw Error('FORBIDDEN');
    return view(saved,scenario);
   }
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
   if(!Number.isSafeInteger(expectedRevision)||expectedRevision<0)throw Error('REVISION_CONFLICT');
   const clean=decodeAcademicEvidence(input);if(!clean)throw Error('INVALID_EVIDENCE_SUBMISSION');
   if(attempt.revision!==expectedRevision){
    const receipt=await deps.readEvidence?.(actor,attempt);
    if(!receipt||receipt.sourceRevision!==expectedRevision||receipt.submissionId!==clean.requestId)throw Error('REVISION_CONFLICT');
   }
   if(!replay(scenario,attempt.commands).finished)throw Error('ATTEMPT_NOT_FINISHED');
   if(!deps.submitEvidence)throw Error('ACADEMIC_SUBMISSION_UNAVAILABLE');
   // RPC compares the persisted payload on retries; it never creates another
   // submission or accepts a changed draft against the original request ID.
   return deps.submitEvidence(actor,{...attempt,revision:expectedRevision},clean);
  },
  async explore(actor:Actor,id:string,input:ExplorationInput){
   const {attempt,access,scenario}=await load(actor,id);
   if(!access.decide)throw Error('FORBIDDEN');
   const allowed=await deps.allowExploration?.(actor,attempt)??false;
   return {id:attempt.id,revision:attempt.revision,...explore(scenario,attempt.commands,input,allowed)};
  },
 };
}
