import {createHash} from 'node:crypto';
import {requireLaboratoryPermission} from './access.ts';
import {readWithFreshAuthorization} from './read-guard.ts';
import {editorialHash, type EditorialVersion} from './versioning.ts';
import type {TeamAggregate, TeamRosterSource, PublishedCorporateScenarioSource, TeamScope} from './team-simulation.ts';
import type {LaboratoryAccessSource} from './contracts.ts';

/** Only existing published catalog activities may be suggested; never generate competencies. */
export interface CorporateTrainingCatalog {
  findActivity(key:string):Promise<{key:string; active:boolean}|null>;
}
export type Deliverable = {id:string; kind:'analysis'|'reflection'|'action_plan'; body:string; decisionSequences:number[]};
export type EvaluationSubmission = {
  participantId:string; revision:number; status:'submitted'|'needs_changes'|'reviewed';
  deliverables:Deliverable[]; submittedAt:string;
  review:null | {
    reviewerId:string; reviewedAt:string; outcome:'needs_changes'|'reviewed'; notes:string;
    rubricFindings:{rubricId:string; finding:'supported'|'partial'|'not_supported'; observation:string}[];
    learningNotes:string[]; developmentActions:{activityKey:string; rationale:string}[];
    /** No competency levels, awards, personnel ranking or automatic certificates. */
  };
};
export type EvaluationAudit = {sequence:number;participantId:string;actorId:string;action:'submit'|'review';requestId:string;at:string;reviewOutcome:'reviewed'|'needs_changes'|null};
export type EvaluationReceipt = {assignmentId:string;participantId:string;revision:number;submissionRevision:number;status:EvaluationSubmission['status']};
export type EvaluationJournal = TeamScope & {
  revision:number; submissions:EvaluationSubmission[]; audit:EvaluationAudit[];
  requests:Record<string,{actorId:string;fingerprint:string;receipt:EvaluationReceipt}>;
};
export interface EvaluationRepository {
  /** Must be a SERIALIZABLE transaction with row lock keyed by org/team/assignment.
   * Membership and authorization must be repeated within the DB transaction under RLS.
   * Persist journal, audit and idempotency receipt atomically, or roll everything back. */
  transaction<T>(scope:TeamScope, work:(current:EvaluationJournal|null)=>Promise<{next:EvaluationJournal;receipt:T}>):Promise<T>;
  /** Tenant-filtered read under RLS; service-role unscoped reads are forbidden. */
  read(scope:TeamScope):Promise<EvaluationJournal|null>;
}
export interface ClosedTeamAssignmentSource {
  /** Existing corporate assignment, not a second set of simulation commands. */
  read(scope:TeamScope):Promise<TeamAggregate|null>;
}
export type EvaluationRequest = {requestId:string;expectedRevision:number;participantId:string};
export type EvaluationReviewInput = {
  outcome:'needs_changes'|'reviewed'; notes:string;
  rubricFindings:{rubricId:string;finding:'supported'|'partial'|'not_supported';observation:string}[];
  learningNotes:string[]; developmentActions:{activityKey:string;rationale:string}[];
};
const ID=/^[A-Za-z0-9_-]{1,100}$/;
const CONTACT=/(?:[^\s@]+@[^\s@]+\.[^\s@]+)|(?:https?:\/\/\S+)|(?:\+?\d[\d\s().-]{7,}\d)/iu;
function reject(code:string):never {throw Error(code);}
function id(x:unknown):x is string{return typeof x==='string'&&ID.test(x)&&!['constructor','prototype','__proto__'].includes(x);}
function safeText(x:unknown,min:number,max:number):string {
  if(typeof x!=='string')reject('INVALID_EVALUATION_INPUT');
  const s=x.normalize('NFC').trim();
  if([...s].length<min||[...s].length>max||/[\p{Cc}\p{Cf}<>]/u.test(s)||CONTACT.test(s))reject('INVALID_EVALUATION_INPUT');
  return s;
}
function canonical(v:unknown):string {
  if(v===null||typeof v==='string'||typeof v==='boolean')return JSON.stringify(v);
  if(typeof v==='number'&&Number.isFinite(v))return JSON.stringify(v);
  if(Array.isArray(v))return '['+v.map(canonical).join(',')+']';
  if(v&&typeof v==='object')return '{'+Object.keys(v).filter(k=>(v as Record<string,unknown>)[k]!==undefined).sort().map(k=>JSON.stringify(k)+':'+canonical((v as Record<string,unknown>)[k])).join(',')+'}';
  reject('INVALID_EVALUATION_INPUT');
}
const hash=(x:unknown)=>createHash('sha256').update(canonical(x)).digest('hex');
const copy=<T>(v:T):T=>structuredClone(v);
function checkScope(s:TeamScope,r?:EvaluationRequest):void {
  if(!s||!id(s.organizationId)||!id(s.teamId)||!id(s.assignmentId)||r&&(!id(r.participantId)||!id(r.requestId)||!Number.isSafeInteger(r.expectedRevision)||r.expectedRevision<0))reject('INVALID_EVALUATION_REQUEST');
}
function checkJournal(current:EvaluationJournal|null,scope:TeamScope):EvaluationJournal|null {
  if(!current)return null;
  if(current.organizationId!==scope.organizationId||current.teamId!==scope.teamId||current.assignmentId!==scope.assignmentId||
    !Number.isSafeInteger(current.revision)||current.revision<1||!Array.isArray(current.submissions)||!Array.isArray(current.audit)||
    !current.requests||typeof current.requests!=='object'||current.audit.length!==current.revision||
    new Set(current.submissions.map(s=>s.participantId)).size!==current.submissions.length||
    current.audit.some((event,i)=>event.sequence!==i+1))reject('EVALUATION_STORE_CORRUPT');
  return current;
}
function cleanDeliverables(value:Deliverable[],team:TeamAggregate,participantId:string):Deliverable[]{
  if(!Array.isArray(value)||value.length<1||value.length>8)reject('INVALID_EVALUATION_INPUT');
  const owned=new Set(team.decisions.flatMap((d,i)=>d.userId===participantId?[i+1]:[]));
  const keys=new Set<string>();
  return value.map(v=>{
    if(!v||!id(v.id)||keys.has(v.id)||!['analysis','reflection','action_plan'].includes(v.kind)||
      !Array.isArray(v.decisionSequences)||v.decisionSequences.length>25)reject('INVALID_EVALUATION_INPUT');
    keys.add(v.id);
    const sequences=v.decisionSequences.map(s=>{if(!Number.isSafeInteger(s)||!owned.has(s))reject('INVALID_EVALUATION_INPUT');return s;});
    if(new Set(sequences).size!==sequences.length)reject('INVALID_EVALUATION_INPUT');
    return {id:v.id,kind:v.kind,body:safeText(v.body,20,3000),decisionSequences:sequences};
  });
}
async function reviewPayload(value:EvaluationReviewInput,version:EditorialVersion,catalog:CorporateTrainingCatalog):Promise<EvaluationSubmission['review']>{
  if(!value||!['reviewed','needs_changes'].includes(value.outcome)||!Array.isArray(value.rubricFindings)||
    !Array.isArray(value.learningNotes)||!Array.isArray(value.developmentActions)||value.learningNotes.length>8||value.developmentActions.length>8)reject('INVALID_EVALUATION_INPUT');
  const rubrics=version.content.rubrics.map(r=>r.id);
  if(value.rubricFindings.length!==rubrics.length||new Set(value.rubricFindings.map(x=>x.rubricId)).size!==rubrics.length)reject('INVALID_EVALUATION_RUBRIC');
  const rubricFindings=value.rubricFindings.map(f=>{
    if(!f||!rubrics.includes(f.rubricId)||!['supported','partial','not_supported'].includes(f.finding))reject('INVALID_EVALUATION_RUBRIC');
    return {rubricId:f.rubricId,finding:f.finding,observation:safeText(f.observation,12,800)};
  });
  const learningNotes=value.learningNotes.map(note=>safeText(note,12,600));
  const keys=new Set<string>();
  const developmentActions=[];
  for(const action of value.developmentActions){
    if(!action||!id(action.activityKey)||keys.has(action.activityKey))reject('INVALID_TRAINING_REFERENCE');
    keys.add(action.activityKey);
    const activity=await catalog.findActivity(action.activityKey);
    if(!activity||activity.key!==action.activityKey||activity.active!==true)reject('INVALID_TRAINING_REFERENCE');
    developmentActions.push({activityKey:activity.key,rationale:safeText(action.rationale,12,500)});
  }
  return {reviewerId:'',reviewedAt:'',outcome:value.outcome,notes:safeText(value.notes,20,1200),rubricFindings,learningNotes,developmentActions};
}
export function corporateEvaluationService(deps:{
  repository:EvaluationRepository; team:ClosedTeamAssignmentSource; roster:TeamRosterSource;
  scenarios:PublishedCorporateScenarioSource; access:LaboratoryAccessSource;
  training:CorporateTrainingCatalog; clock?:()=>string;
}){
  const clock=deps.clock??(()=>new Date().toISOString());
  async function context(scope:TeamScope):Promise<{team:TeamAggregate;version:EditorialVersion}>{
    const team=await deps.team.read(scope);
    if(!team||team.organizationId!==scope.organizationId||team.teamId!==scope.teamId||team.assignmentId!==scope.assignmentId||team.status!=='closed')reject('TEAM_EVALUATION_UNAVAILABLE');
    const version=await deps.scenarios.version(scope,team.scenarioId,team.scenarioVersion);
    if(!version||version.content.organizationId!==scope.organizationId||version.content.teamId!==scope.teamId||
       version.content.id!==team.scenarioId||version.version!==team.scenarioVersion||version.contentHash!==team.scenarioHash||
       version.contentHash!==editorialHash(version.content)||!['published','archived'].includes(version.state)||
       version.review?.decision!=='approve'||!version.review.privacyReviewed)reject('TEAM_EVALUATION_UNAVAILABLE');
    return {team,version};
  }
  async function participant(actor:string,scope:TeamScope,team?:TeamAggregate):Promise<void>{
    if(!id(actor)||(team&&!team.seats.some(s=>s.userId===actor)))reject('NOT_FOUND');
    const member=await deps.roster.member(actor,scope.organizationId,scope.teamId);
    if(!member||member.userId!==actor||member.organizationId!==scope.organizationId||member.teamId!==scope.teamId||
      !member.profileActive||!member.organizationActive||!member.membershipActive||!member.teamActive||!member.teamMemberActive)reject('NOT_FOUND');
  }
  async function mutate(actor:string,scope:TeamScope,req:EvaluationRequest,action:'submit'|'review',payload:Deliverable[]|EvaluationReviewInput):Promise<EvaluationReceipt>{
    checkScope(scope,req);if(!id(actor))reject('INVALID_EVALUATION_REQUEST');
    const permission=action==='review'?'review':null;
    if(permission)await requireLaboratoryPermission(deps.access,actor,scope,permission);
    else {const {team}=await context(scope);await participant(actor,scope,team);if(actor!==req.participantId)reject('NOT_FOUND');}
    return deps.repository.transaction(scope,async raw=>{
      const {team,version}=await context(scope);
      if(permission)await requireLaboratoryPermission(deps.access,actor,scope,permission);
      else {await participant(actor,scope,team);if(actor!==req.participantId)reject('NOT_FOUND');}
      if(!team.seats.some(s=>s.userId===req.participantId))reject('NOT_FOUND');
      const current=checkJournal(raw,scope);
      const fingerprint=hash({actor,scope,req,action,payload});
      const prior=current&&Object.prototype.hasOwnProperty.call(current.requests,req.requestId)?current.requests[req.requestId]:null;
      if(prior){if(prior.actorId!==actor||prior.fingerprint!==fingerprint)reject('IDEMPOTENCY_CONFLICT');return {next:copy(current!),receipt:copy(prior.receipt)};}
      if((current?.revision??0)!==req.expectedRevision)reject('REVISION_CONFLICT');
      const record:EvaluationJournal=current?copy(current):{...scope,revision:0,submissions:[],audit:[],requests:Object.create(null)};
      let submission=record.submissions.find(s=>s.participantId===req.participantId);
      const instant=clock();if(!Number.isFinite(Date.parse(instant)))reject('INVALID_EVALUATION_CLOCK');
      if(action==='submit'){
        if(submission&&submission.status!=='needs_changes')reject('EVALUATION_ALREADY_SUBMITTED');
        const clean=cleanDeliverables(payload as Deliverable[],team,actor);
        if(submission){submission.deliverables=clean;submission.submittedAt=instant;submission.status='submitted';submission.review=null;submission.revision++;}
        else {submission={participantId:actor,revision:1,status:'submitted',deliverables:clean,submittedAt:instant,review:null};record.submissions.push(submission);}
      }else{
        if(!submission||submission.status!=='submitted'||actor===req.participantId)reject('EVALUATION_REVIEW_DENIED');
        const review=await reviewPayload(payload as EvaluationReviewInput,version,deps.training);
        submission.status=review!.outcome;submission.review={...review!,reviewerId:actor,reviewedAt:instant};submission.revision++;
      }
      record.revision++;
      record.audit.push({sequence:record.revision,participantId:req.participantId,actorId:actor,action,requestId:req.requestId,at:instant,reviewOutcome:action==='review'?submission!.review!.outcome:null});
      const receipt:EvaluationReceipt={assignmentId:scope.assignmentId,participantId:req.participantId,revision:record.revision,submissionRevision:submission!.revision,status:submission!.status};
      record.requests[req.requestId]={actorId:actor,fingerprint,receipt:copy(receipt)};
      // Catalog lookups and other awaits may have outlived actor authorization.
      // Revalidate while the atomic journal transaction is still open; abort on revocation.
      if(permission)await requireLaboratoryPermission(deps.access,actor,scope,permission);
      else await participant(actor,scope,team);
      return {next:record,receipt};
    });
  }
  return {
    submit:(actor:string,scope:TeamScope,req:EvaluationRequest,deliverables:Deliverable[])=>mutate(actor,scope,req,'submit',deliverables),
    review:(actor:string,scope:TeamScope,req:EvaluationRequest,review:EvaluationReviewInput)=>mutate(actor,scope,req,'review',review),
    async view(actor:string,scope:TeamScope,participantId:string):Promise<EvaluationSubmission|null>{
      checkScope(scope);if(!id(actor)||!id(participantId))reject('NOT_FOUND');
      const authorize=async(team?:TeamAggregate)=>{
        if(actor===participantId)await participant(actor,scope,team);
        else await requireLaboratoryPermission(deps.access,actor,scope,'review');
      };
      const result=await readWithFreshAuthorization(
        async()=>{await authorize();},
        async()=>{
          const {team}=await context(scope);
          if(!team.seats.some(seat=>seat.userId===participantId))reject('NOT_FOUND');
          const current=checkJournal(await deps.repository.read(scope),scope);
          return {team,submission:copy(current?.submissions.find(s=>s.participantId===participantId)??null)};
        },
        async({team})=>{await authorize(team);},
      );
      return result.submission;
    },
  };
}
