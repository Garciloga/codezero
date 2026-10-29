import {createHash} from 'node:crypto';
import {previewStaffImport,type StaffImportRow,type StaffImportPreview} from './bulk-import.ts';
import {validId,validTimestamp} from './shared.ts';

/** No DB calls, invitation sends, role grants, or commits in this module.
 * IDs and actor privileges MUST originate from a live server session/RLS. */
export type ImportPlanFailure =
  'INVALID_INPUT'|'INVALID_TIME'|'INVALID_ROWS'|'TENANT_MISMATCH'|
  'FORBIDDEN'|'CONFLICT'|'STALE_PREVIEW'|'EXPIRED'|'INVALID_TRANSITION';
export type ImportPlanResult<T> =
  | {readonly ok:true;readonly value:T}
  | {readonly ok:false;readonly reason:ImportPlanFailure};
const pass=<T>(value:T):ImportPlanResult<T>=>({ok:true,value});
const deny=<T=never>(reason:ImportPlanFailure):ImportPlanResult<T>=>({ok:false,reason});
export interface StaffImportPlan {
  readonly batchId:string;
  readonly organizationId:string;
  readonly requestedByUserId:string;
  readonly preparedAt:string;
  readonly expiresAt:string;
  /** SHA256 binds the normalized full proposed batch without exposing PII. */
  readonly fingerprint:string;
  readonly rowCount:number;
  readonly revision: number;
  readonly status:'prepared'|'approved'|'rejected';
  readonly approval:{
    readonly actionId:string;readonly reviewerUserId:string;
    readonly decidedAt:string;readonly fingerprint:string;
  }|null;
  readonly writeEnabled:false;
  readonly needsDurableAuthorization:true;
}
export interface ImportAdminScope {
  readonly organizationId:string;
  readonly userId:string;
  readonly active:true;
  /** MUST be established via fresh server authorization, never from JSON. */
  readonly role:'owner'|'admin'|'manager'|'supervisor'|'employee';
}
export interface ImportApprovalCommand {
  readonly actionId:string;
  readonly reviewerUserId:string;
  readonly expectedRevision:number;
  readonly decision:'approve'|'reject';
  readonly confirmedFingerprint:string;
  readonly decidedAt:string;
}
const hex=/^[a-f0-9]{64}$/;
const DAY=24*3600*1000;
/**
 * Canonical preimage for the F4 approval fingerprint. Keeping the bytes in one
 * place means a later SQL writer can verify SHA256(payload) itself, instead
 * of trusting the digest supplied by an HTTP client.
 * Contains PII: NEVER log/store this outside the existing canonical company
 * import staging tables and never return it in API responses.
 */
export function previewFingerprintPayload(preview:StaffImportPreview):string {
  return JSON.stringify({
    version:1,organizationId:preview.organizationId,
    rows:preview.accepted.map(r=>[r.index,r.externalEmployeeId,r.email,r.teamCode,r.positionKey]),
  });
}
export function previewFingerprint(preview:StaffImportPreview):string {
  // Hash integrity is not authentication: persisted approval and live RLS
  // membership must still be independently checked in the transaction.
  return createHash('sha256').update(previewFingerprintPayload(preview)).digest('hex');
}
export function prepareStaffImportPlan(input:{
  batchId:string;organizationId:string;requestedByUserId:string;
  rows:readonly StaffImportRow[];preparedAt:string;expiresAt:string;
}):ImportPlanResult<StaffImportPlan> {
  if(!input||![input.batchId,input.organizationId,input.requestedByUserId].every(validId)||
     !Array.isArray(input.rows))return deny('INVALID_INPUT');
  if(!validTimestamp(input.preparedAt)||!validTimestamp(input.expiresAt))return deny('INVALID_TIME');
  const duration=Date.parse(input.expiresAt)-Date.parse(input.preparedAt);
  if(duration<=0||duration>DAY)return deny('INVALID_TIME');
  const preview=previewStaffImport({organizationId:input.organizationId,rows:input.rows});
  if(!preview.ok)return deny('INVALID_ROWS');
  // Never silently drop invalid rows before an administrator approves.
  if(preview.value.errors.length||preview.value.accepted.length!==input.rows.length)return deny('INVALID_ROWS');
  return pass({batchId:input.batchId,organizationId:input.organizationId,
    requestedByUserId:input.requestedByUserId,
    preparedAt:input.preparedAt,expiresAt:input.expiresAt,
    fingerprint:previewFingerprint(preview.value),rowCount:preview.value.accepted.length,
    revision:1,status:'prepared',approval:null,writeEnabled:false,
    needsDurableAuthorization:true});
}

/** Pure proposal for an authorized administrative transaction. Database must
 * lock the plan, compare revision, independently reload normalized rows,
 * validate actor/membership/fingerprint and persist the audit atomically.
 * APPROVED here NEVER enables database writes. */
export function approveStaffImportPlan(input:{
  current:StaffImportPlan;actor:ImportAdminScope;command:ImportApprovalCommand;
}):ImportPlanResult<StaffImportPlan> {
  if(!input||!input.current||!input.actor||!input.command)return deny('INVALID_INPUT');
  const {current,actor,command}=input;
  if(![current.batchId,current.organizationId,current.requestedByUserId,
       actor.userId,actor.organizationId,command.actionId,command.reviewerUserId].every(validId)||
     !hex.test(current.fingerprint)||current.rowCount<1||current.rowCount>5000||
     !Number.isSafeInteger(current.revision)||current.revision<1||
     current.writeEnabled!==false||current.needsDurableAuthorization!==true||
     !validTimestamp(current.preparedAt)||!validTimestamp(current.expiresAt)||
     !['prepared','approved','rejected'].includes(current.status)||
     !['approve','reject'].includes(command.decision)||!Number.isSafeInteger(command.expectedRevision)||
     command.expectedRevision<1||!hex.test(command.confirmedFingerprint))return deny('INVALID_INPUT');
  if(!validTimestamp(command.decidedAt))return deny('INVALID_TIME');
  if(actor.active!==true||!['owner','admin'].includes(actor.role)||
     actor.userId!==command.reviewerUserId)return deny('FORBIDDEN');
  if(actor.organizationId!==current.organizationId)return deny('TENANT_MISMATCH');
  // Intent identity is stable; mismatched replay is never considered idempotent.
  if(current.approval?.actionId===command.actionId){
    return current.approval.reviewerUserId===actor.userId&&
      current.approval.fingerprint===command.confirmedFingerprint&&
      command.expectedRevision===current.revision-1&&
      current.status===(command.decision==='approve'?'approved':'rejected')
      ?pass(current):deny('CONFLICT');
  }
  if(command.expectedRevision!==current.revision)return deny('CONFLICT');
  if(current.status!=='prepared')return deny('INVALID_TRANSITION');
  if(command.confirmedFingerprint!==current.fingerprint)return deny('STALE_PREVIEW');
  const now=Date.parse(command.decidedAt);
  if(now<Date.parse(current.preparedAt))return deny('INVALID_TIME');
  if(now>Date.parse(current.expiresAt))return deny('EXPIRED');
  return pass({...current,revision:current.revision+1,
    status:command.decision==='approve'?'approved':'rejected',
    approval:{actionId:command.actionId,reviewerUserId:actor.userId,
      decidedAt:command.decidedAt,fingerprint:command.confirmedFingerprint}});
}

/** Checks a fresh preview against the previously approved *intent*.
 * This is deliberately not a commit method or a substitute for a SQL lock. */
export function stillMatchesApprovedImport(plan:StaffImportPlan,preview:StaffImportPreview,at:string):boolean {
  return !!plan&&!!preview&&validTimestamp(at)&&plan.status==='approved'&&
    plan.writeEnabled===false&&plan.needsDurableAuthorization===true&&
    plan.organizationId===preview.organizationId&&
    preview.errors.length===0&&preview.accepted.length===plan.rowCount&&
    Date.parse(at)<=Date.parse(plan.expiresAt)&&
    Date.parse(at)>=Date.parse(plan.preparedAt)&&
    previewFingerprint(preview)===plan.fingerprint;
}
