import {validateScenario, type Scenario} from './engine.ts';
import {auditScenarioForPublication, type PublicationAudit} from './scenario-publication-audit.ts';
import {auditScenarioRevision, type RevisionDiff} from './scenario-revision-audit.ts';

/** Deterministic, pure transition planner. Not a security or persistence boundary.
 * The server MUST load the snapshot/scenarios and resolve actor permissions from
 * trusted, current membership; use a database CAS + durable audit/outbox in one
 * transaction. Client-supplied permissions or previous scenario are untrusted.
 */
export type EditorialStage='draft'|'validated'|'in_review'|'published'|'archived';
export type EditorialPermission='edit'|'review'|'publish'|'archive';
export type EditorialActor={id:string;organizationId:string;permissions:readonly EditorialPermission[]};
export type EditorialSnapshot={
 organizationId:string;scenarioId:string;scenarioVersion:number;authorId:string;
 stage:EditorialStage;revision:number;contentRevision:number;contributors:string[];
 validatedContentRevision:number|null;reviewerId:string|null;
 reviewedContentRevision:number|null;changesRequestedOnRevision:number|null;
 publishedContentRevision:number|null;
};
export type EditorialCommand=
 |{type:'edit';nextContentRevision:number}
 |{type:'validate';scenario:Scenario;previousPublished?:Scenario;acknowledgeWarnings?:boolean}
 |{type:'submit_review'}
 |{type:'approve'}
 |{type:'request_changes'}
 |{type:'reopen'}
 |{type:'publish'}
 |{type:'archive'};
export type EditorialTransition={
 before:EditorialStage;after:EditorialStage;
 actorId:string;type:EditorialCommand['type'];expectedRevision:number;
 snapshot:EditorialSnapshot;
 publicationAudit?:PublicationAudit;
 previousVersionDiff?:RevisionDiff;
};
const ID=/^[a-zA-Z0-9_-]{1,100}$/;
function fail(code:string):never{throw Error(code);}
function validId(value:unknown):value is string{return typeof value==='string'&&ID.test(value);}
function natural(value:unknown):value is number{return Number.isSafeInteger(value)&&Number(value)>=0;}
function actorCheck(actor:EditorialActor,organizationId:string,permission:EditorialPermission){
 if(!actor||!validId(actor.id)||!validId(actor.organizationId)||!Array.isArray(actor.permissions)||
  actor.organizationId!==organizationId)fail('EDITORIAL_ACCESS_DENIED');
 if(!actor.permissions.includes(permission))fail('EDITORIAL_ACCESS_DENIED');
}
function assertSnapshot(s:EditorialSnapshot){
 if(!s||!validId(s.organizationId)||!validId(s.scenarioId)||!validId(s.authorId)||
  !Number.isSafeInteger(s.scenarioVersion)||s.scenarioVersion<1||!natural(s.revision)||!natural(s.contentRevision)||
  !['draft','validated','in_review','published','archived'].includes(s.stage)||!Array.isArray(s.contributors)||
  s.contributors.length===0||s.contributors.length>100||!s.contributors.includes(s.authorId)||
  s.contributors.some(id=>!validId(id))||new Set(s.contributors).size!==s.contributors.length)fail('INVALID_EDITORIAL_SNAPSHOT');
 const revs=[s.validatedContentRevision,s.reviewedContentRevision,s.changesRequestedOnRevision,s.publishedContentRevision];
 if(revs.some(value=>value!==null&&(!natural(value)||value>s.contentRevision))||
  (s.reviewerId!==null&&!validId(s.reviewerId)))fail('INVALID_EDITORIAL_SNAPSHOT');
 if(s.stage==='draft'&&(s.validatedContentRevision!==null||s.reviewerId!==null||s.reviewedContentRevision!==null||s.publishedContentRevision!==null))fail('INVALID_EDITORIAL_SNAPSHOT');
 if(s.stage==='validated'&&(s.validatedContentRevision!==s.contentRevision||s.reviewerId!==null||s.reviewedContentRevision!==null||s.publishedContentRevision!==null))fail('INVALID_EDITORIAL_SNAPSHOT');
 if(s.stage==='in_review'&&(s.validatedContentRevision!==s.contentRevision||s.publishedContentRevision!==null||
  (s.reviewerId===null)!==(s.reviewedContentRevision===null)||
  (s.reviewedContentRevision!==null&&s.reviewedContentRevision!==s.contentRevision)||
  (s.reviewerId!==null&&s.contributors.includes(s.reviewerId))))fail('INVALID_EDITORIAL_SNAPSHOT');
 if(['published','archived'].includes(s.stage)&&(s.publishedContentRevision!==s.contentRevision||
  s.reviewedContentRevision!==s.contentRevision||s.reviewerId===null||s.contributors.includes(s.reviewerId)||
  s.validatedContentRevision!==s.contentRevision))fail('INVALID_EDITORIAL_SNAPSHOT');
}
/** Creation is allowed only for a draft; this does not write anything. */
export function createEditorialDraft(organizationId:string,scenario:Scenario,author:EditorialActor):EditorialSnapshot{
 if(!validId(organizationId))fail('INVALID_ORGANIZATION');
 actorCheck(author,organizationId,'edit');
 validateScenario(scenario);
 return {organizationId,scenarioId:scenario.id,scenarioVersion:scenario.version,
  authorId:author.id,stage:'draft',revision:0,contentRevision:0,contributors:[author.id],
  validatedContentRevision:null,reviewerId:null,reviewedContentRevision:null,
  changesRequestedOnRevision:null,publishedContentRevision:null};
}
/** Preview a state change. Callers must commit only via transactional CAS with
 * expectedRevision, authorizations, frozen content and an audit log. */
export function planEditorialTransition(current:EditorialSnapshot,actor:EditorialActor,
 expectedRevision:number,command:EditorialCommand):EditorialTransition{
 assertSnapshot(current);
 if(!natural(expectedRevision)||expectedRevision!==current.revision)fail('EDITORIAL_REVISION_CONFLICT');
 if(!command||typeof command!=='object')fail('INVALID_EDITORIAL_COMMAND');
 const requireStage=(...allowed:EditorialStage[])=>{if(!allowed.includes(current.stage))fail('EDITORIAL_TRANSITION_DENIED');};
 const next:EditorialSnapshot={...current,contributors:[...current.contributors],revision:current.revision+1};
 const addContributor=()=>{if(!next.contributors.includes(actor.id)){if(next.contributors.length>=100)fail('EDITORIAL_CONTRIBUTOR_LIMIT');next.contributors.push(actor.id);}};
 let publicationAudit:PublicationAudit|undefined,previousVersionDiff:RevisionDiff|undefined;
 switch(command.type){
  case 'edit':
   actorCheck(actor,current.organizationId,'edit');requireStage('draft');
   if(!natural(command.nextContentRevision)||command.nextContentRevision!==current.contentRevision+1)
    fail('EDITORIAL_CONTENT_REVISION_CONFLICT');
   next.contentRevision=command.nextContentRevision;addContributor();break;
  case 'validate':{
   actorCheck(actor,current.organizationId,'edit');requireStage('draft');
   const scenario=command.scenario;
   if(!scenario||scenario.id!==current.scenarioId||scenario.version!==current.scenarioVersion)
    fail('EDITORIAL_SCENARIO_MISMATCH');
   if(current.changesRequestedOnRevision!==null&&current.contentRevision<=current.changesRequestedOnRevision)
    fail('EDITORIAL_REQUIRES_CHANGES');
   publicationAudit=auditScenarioForPublication(scenario);
   if(publicationAudit.hasBlockingIssues)fail('EDITORIAL_PUBLICATION_BLOCKED');
   if(publicationAudit.findings.some(f=>f.severity==='warning')&&command.acknowledgeWarnings!==true)
    fail('EDITORIAL_WARNINGS_UNACKNOWLEDGED');
   if(current.scenarioVersion>1&&!command.previousPublished)fail('EDITORIAL_PREVIOUS_VERSION_REQUIRED');
   if(command.previousPublished){
    const revision=auditScenarioRevision(command.previousPublished,scenario);
    if(!revision.eligibleForNewReview)fail('EDITORIAL_VERSION_INTEGRITY_FAILED');
    previousVersionDiff=revision.diff;
   }
   addContributor();next.stage='validated';next.validatedContentRevision=current.contentRevision;
   break;
  }
  case 'submit_review':
   actorCheck(actor,current.organizationId,'edit');requireStage('validated');
   addContributor();next.stage='in_review';break;
  case 'approve':
   actorCheck(actor,current.organizationId,'review');requireStage('in_review');
   if(current.contributors.includes(actor.id))fail('EDITORIAL_SELF_REVIEW_DENIED');
   if(current.reviewerId!==null)fail('EDITORIAL_ALREADY_REVIEWED');
   next.reviewerId=actor.id;next.reviewedContentRevision=current.contentRevision;break;
  case 'request_changes':
   actorCheck(actor,current.organizationId,'review');requireStage('in_review');
   if(current.contributors.includes(actor.id))fail('EDITORIAL_SELF_REVIEW_DENIED');
   if(current.reviewerId!==null)fail('EDITORIAL_ALREADY_REVIEWED');
   next.stage='draft';next.validatedContentRevision=null;
   next.reviewerId=null;next.reviewedContentRevision=null;
   next.changesRequestedOnRevision=current.contentRevision;
   break;
  case 'reopen':
   actorCheck(actor,current.organizationId,'edit');requireStage('validated','in_review');
   next.stage='draft';next.validatedContentRevision=null;
   next.reviewerId=null;next.reviewedContentRevision=null;addContributor();break;
  case 'publish':
   actorCheck(actor,current.organizationId,'publish');requireStage('in_review');
   if(current.reviewerId===null||current.reviewedContentRevision!==current.contentRevision||
    current.validatedContentRevision!==current.contentRevision)fail('EDITORIAL_APPROVAL_REQUIRED');
   next.stage='published';next.publishedContentRevision=current.contentRevision;break;
  case 'archive':
   actorCheck(actor,current.organizationId,'archive');requireStage('published');
   next.stage='archived';break;
  default: fail('INVALID_EDITORIAL_COMMAND');
 }
 return {before:current.stage,after:next.stage,actorId:actor.id,type:command.type,
  expectedRevision,snapshot:next,...(publicationAudit?{publicationAudit}:{}),
  ...(previousVersionDiff?{previousVersionDiff}:{})};
}
