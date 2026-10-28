import {corporateTeamService} from './team-simulation.ts';
import {corporateEvaluationService} from './evaluation.ts';
import {companyLibraryService} from './company-library.ts';
import {editorialService} from './versioning.ts';
import {requireLaboratoryPermission} from './access.ts';
import type {LaboratoryAccessSource} from './contracts.ts';
import type {ScenarioEditorInput} from './editor.ts';
import type {Command} from '../engine.ts';
import type {Deliverable,EvaluationReviewInput} from './evaluation.ts';
import type {SimulatedCompanyInput} from './contracts.ts';
export type ManagementServices={
 actorId:string;access:LaboratoryAccessSource;revalidate:()=>Promise<boolean>;
 company:ReturnType<typeof companyLibraryService>;editor:ReturnType<typeof editorialService>;
 team:ReturnType<typeof corporateTeamService>;participantTeam:ReturnType<typeof corporateTeamService>;
 evaluation:ReturnType<typeof corporateEvaluationService>;participantEvaluation:ReturnType<typeof corporateEvaluationService>;
};
export type ManagementCommand={kind:'company'|'scenario'|'team'|'evaluation';action:string;organizationId:string;
 teamId?:string;resourceId:string;version:number;expectedRevision:number;requestId:string;participantId?:string;payload?:Record<string,unknown>};
const record=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v)&&Object.getPrototypeOf(v)===Object.prototype;
const id=(v:unknown):v is string=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,100}$/.test(v)&&!['__proto__','prototype','constructor'].includes(v);
const uuid=(v:unknown):v is string=>typeof v==='string'&&/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(v);
const exact=(v:Record<string,unknown>,keys:readonly string[])=>Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k));
const integer=(v:unknown,min:number,max:number)=>Number.isSafeInteger(v)&&Number(v)>=min&&Number(v)<=max;
export function decodeManagement(value:unknown):ManagementCommand|null{
 if(!record(value)||typeof value.kind!=='string'||typeof value.action!=='string'||!['company','scenario','team','evaluation'].includes(String(value.kind))||!uuid(value.organizationId)||!id(value.resourceId)||
  !id(value.requestId)||!integer(value.version,1,100)||!integer(value.expectedRevision,0,2147483647)||
  (value.teamId!==undefined&&!uuid(value.teamId))||(value.participantId!==undefined&&!uuid(value.participantId))||
  !exact(value,['kind','action','organizationId','resourceId','version','expectedRevision','requestId',...(value.teamId!==undefined?['teamId']:[]),...(value.participantId!==undefined?['participantId']:[]),...(Object.hasOwn(value,'payload')?['payload']:[])]))return null;
 const action=String(value.action),kind=value.kind,p=value.payload;
 if(kind==='company'&&value.teamId!==undefined)return null;
 const actions=kind==='company'?['save','submit_review','review','publish','archive','fork']:kind==='scenario'?['save','validate','submit_review','review','publish','archive','fork']:kind==='team'?['create','activate','decide','close']:['submit','review'];
 if(!actions.includes(action)||(['team','evaluation'].includes(String(kind))&&!value.teamId)||(kind!=='evaluation'&&value.participantId!==undefined))return null;
 const keys=kind==='company'&&action==='save'?['name','sector','context','challenges','resources','objectives']:
  kind==='company'&&action==='review'?['decision','privacyReviewed']:
  kind==='scenario'&&action==='save'?['templateId','templateVersion','scenario','actors','constraints','rubrics','bindings','sourceDeclaration']:
  kind==='scenario'&&action==='review'?['decision','rationale','privacyReviewed']:
  kind==='team'&&action==='create'?['scenarioId','scenarioVersion','seats']:
  kind==='team'&&action==='decide'?['requestId','node','choice','reason','confidence','assistance']:
  kind==='evaluation'&&action==='submit'?['deliverables']:
  kind==='evaluation'&&action==='review'?['outcome','notes','rubricFindings','learningNotes','developmentActions']:[];
 if(keys.length?(!record(p)||!exact(p,keys)):Object.hasOwn(value,'payload'))return null;
 if(record(p)&&action==='review'&&(kind==='company'||kind==='scenario')&&(!['approve','request_changes'].includes(String(p.decision))||typeof p.privacyReviewed!=='boolean'))return null;
 if(record(p)&&kind==='team'&&action==='decide'&&(p.requestId!==value.requestId||!id(p.node)||!id(p.choice)||typeof p.reason!=='string'||!integer(p.confidence,0,100)||!['guided','independent'].includes(String(p.assistance))))return null;
 return value as ManagementCommand;
}
/** Actor, current grants and database clients are injected by the verified
 * server session. Client-provided organization IDs select resources, not rights. */
export async function executeManagement(s:ManagementServices,c:ManagementCommand){
 if(!await s.revalidate())throw Error('FORBIDDEN');
 const actor=s.actorId,scope={organizationId:c.organizationId,teamId:c.teamId};
 const participant=c.kind==='team'&&c.action==='decide'||c.kind==='evaluation'&&c.action==='submit';
 if(!participant)await requireLaboratoryPermission(s.access,actor,scope,'read');
 const request={version:c.version,expectedRevision:c.expectedRevision,requestId:c.requestId};const p=c.payload!;
 let receipt:unknown;
 if(c.kind==='company'){
  const r={...request,organizationId:c.organizationId,companyId:c.resourceId};
  if(c.action==='save')receipt=await s.company.save(actor,r,p as SimulatedCompanyInput);
  else if(c.action==='review')receipt=await s.company.review(actor,r,p.decision as 'approve'|'request_changes',p.privacyReviewed as boolean);
  else if(c.action==='submit_review')receipt=await s.company.submitForReview(actor,r);
  else if(c.action==='publish')receipt=await s.company.publish(actor,r);
  else if(c.action==='archive')receipt=await s.company.archive(actor,r);
  else receipt=await s.company.fork(actor,r);
 }else if(c.kind==='scenario'){
  const r={...request,...scope,scenarioId:c.resourceId};
  if(c.action==='save')receipt=await s.editor.save(actor,r,{...p,...scope,id:c.resourceId,version:c.version} as ScenarioEditorInput);
  else if(c.action==='validate')receipt=await s.editor.validate(actor,r);
  else if(c.action==='submit_review')receipt=await s.editor.submitForReview(actor,r);
  else if(c.action==='review')receipt=await s.editor.review(actor,r,p.decision as 'approve'|'request_changes',String(p.rationale),p.privacyReviewed as boolean);
  else if(c.action==='publish')receipt=await s.editor.publish(actor,r);
  else if(c.action==='archive')receipt=await s.editor.archive(actor,r);
  else receipt=await s.editor.fork(actor,r);
 }else{
  const r={expectedRevision:c.expectedRevision,requestId:c.requestId},teamScope={organizationId:c.organizationId,teamId:c.teamId!,assignmentId:c.resourceId};
  if(c.kind==='team'){
   if(c.action==='create')receipt=await s.team.create(actor,teamScope,r,String(p.scenarioId),Number(p.scenarioVersion),p.seats as Parameters<typeof s.team.create>[5]);
   else if(c.action==='decide')receipt=await s.participantTeam.submit(actor,teamScope,r,p as Command);
   else if(c.action==='activate')receipt=await s.team.activate(actor,teamScope,r);
   else receipt=await s.team.close(actor,teamScope,r);
  }else{
   const req={...r,participantId:c.participantId??actor};
   if(c.action==='submit'){
    if(req.participantId!==actor)throw Error('FORBIDDEN');
    receipt=await s.participantEvaluation.submit(actor,teamScope,req,p.deliverables as Deliverable[]);
   }else receipt=await s.evaluation.review(actor,teamScope,req,p as EvaluationReviewInput);
  }
 }
 // A lost/revoked session after a committed write is not proof of rollback.
 if(!await s.revalidate())throw Error('OPERATION_STATUS_UNKNOWN');
 return receipt;
}
