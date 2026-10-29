import {previewStaffImport,type StaffImportRow} from './bulk-import.ts';
import {previewFingerprint,previewFingerprintPayload} from './bulk-import-plan.ts';

/** F4-03 staging contract only. This is never an invitation, an Auth user
 * creation, a role grant or a claim that future seats are reserved.
 * The SQL transaction MUST reauthorize and recompute SHA256(payload).
 */
export interface ApprovedStageScope {
 readonly organizationId:string;
 readonly actorId:string;
 readonly role:'owner'|'admin'|'manager'|'supervisor'|'learner';
 readonly active:boolean;
 /** From authoritative active contract/usage queries, never client input. */
 readonly availableSeats:number;
 readonly checkedAt:string;
}
export interface ApprovedImportReceipt {
 readonly organizationId:string;
 readonly batchId:string;
 readonly fingerprint:string;
 readonly rowCount:number;
 readonly revision:number;
 readonly status:'prepared'|'approved'|'rejected'|'voided'|'staged'|'rolled_back';
 readonly expiresAt:string;
}
export interface CanonicalStageRow {
 readonly email:string;
 readonly role:'learner';
 readonly display_name:null;
 readonly job_title:null;
 readonly team:string;
 readonly reports_to_email:null;
}
export type StagePlan =
 | {readonly ok:false;readonly reason:
    'INVALID_INPUT'|'FORBIDDEN'|'TENANT_MISMATCH'|'STALE_PREVIEW'|
    'NOT_APPROVED'|'EXPIRED'|'TEAM_MAPPING_REQUIRED'|'UNKNOWN_POSITION'|'CAPACITY_CHANGED'}
 | {readonly ok:true;readonly value:{
     readonly organizationId:string;
     readonly batchId:string;
     readonly expectedRevision:2;
     readonly fingerprint:string;
     /** Confidential canonical preimage, sent server-to-DB only. Never log. */
     readonly payload:string;
     readonly canonicalRows:readonly CanonicalStageRow[];
     /** Internal-only linkage: no account, role or course assignment. */
     readonly positionLinks:readonly {
       externalEmployeeId:string;email:string;teamCode:string;positionKey:string;
     }[];
     readonly rowCount:number;
     readonly writeEnabled:false;
     readonly requiresDbCommit:true;
     readonly invitationsSent:0;
   }};
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const hash=/^[a-f0-9]{64}$/;
const deny=(reason:Extract<StagePlan,{ok:false}>['reason']):StagePlan=>({ok:false,reason});
/**
 * Constrains existing F4 profile to the already-shipped canonical company
 * importer: role learner only; teamCode must exactly equal a verified active
 * company team NAME, because the original schema exposes team name, not code.
 * positionKey/externalEmployeeId remain in the digest; neither is mapped to
 * job_title/roles or silently granted. No partial imports or row omissions.
 */
export function planApprovedImportStaging(input:{
  readonly scope:ApprovedStageScope;
  readonly approved:ApprovedImportReceipt;
  readonly rows:readonly StaffImportRow[];
  readonly activeTeamNames:readonly string[];
  readonly publishedPositionKeys:readonly string[];
}):StagePlan{
  if(!input||!input.scope||!input.approved||!Array.isArray(input.rows)||
     !Array.isArray(input.activeTeamNames)||!Array.isArray(input.publishedPositionKeys))return deny('INVALID_INPUT');
  const {scope,approved,rows,activeTeamNames,publishedPositionKeys}=input;
  if(!uuid.test(scope.organizationId)||!uuid.test(scope.actorId)||
     !uuid.test(approved.batchId)||!uuid.test(approved.organizationId)||
     !hash.test(approved.fingerprint)||!Number.isSafeInteger(approved.rowCount)||
     !Number.isFinite(Date.parse(scope.checkedAt))||
     !Number.isFinite(Date.parse(approved.expiresAt))||
     !Number.isInteger(scope.availableSeats)||scope.availableSeats<0)
    return deny('INVALID_INPUT');
  if(!scope.active||!['owner','admin'].includes(scope.role))return deny('FORBIDDEN');
  if(scope.organizationId!==approved.organizationId)return deny('TENANT_MISMATCH');
  if(approved.status!=='approved'||approved.revision!==2)return deny('NOT_APPROVED');
  if(Date.parse(scope.checkedAt)>Date.parse(approved.expiresAt))
    return deny('EXPIRED');
  if(rows.length<1||rows.length>100||approved.rowCount!==rows.length)
    return deny('INVALID_INPUT');
  const preview=previewStaffImport({organizationId:scope.organizationId,rows});
  if(!preview.ok||preview.value.errors.length||preview.value.accepted.length!==rows.length)
    return deny('INVALID_INPUT');
  const digest=previewFingerprint(preview.value);
  if(digest!==approved.fingerprint)return deny('STALE_PREVIEW');
  const teams=new Set(activeTeamNames);
  if(preview.value.accepted.some(row=>!teams.has(row.teamCode)))
    return deny('TEAM_MAPPING_REQUIRED');
  // Position keys MUST be verified against the published professional
  // catalog by the server, and then independently checked in PostgreSQL.
  // They are only proposed learning tracks, never an employment title.
  const positions=new Set(publishedPositionKeys);
  if(preview.value.accepted.some(row=>!positions.has(row.positionKey)))
    return deny('UNKNOWN_POSITION');
  if(scope.availableSeats<rows.length)return deny('CAPACITY_CHANGED');
  const payload=previewFingerprintPayload(preview.value);
  if(new TextEncoder().encode(payload).length>64000)return deny('INVALID_INPUT');
  const canonicalRows=preview.value.accepted.map(row=>({
    email:row.email,role:'learner' as const,
    display_name:null,job_title:null,team:row.teamCode,reports_to_email:null,
  }));
  return {ok:true,value:{
    organizationId:scope.organizationId,batchId:approved.batchId,
    expectedRevision:2,fingerprint:digest,payload,canonicalRows,
    rowCount:rows.length,writeEnabled:false,requiresDbCommit:true,
    positionLinks:preview.value.accepted.map(row=>({
      externalEmployeeId:row.externalEmployeeId,email:row.email,
      teamCode:row.teamCode,positionKey:row.positionKey,
    })),
    invitationsSent:0,
  }};
}
export function canRollbackUnqueuedStage(input:{
  status:'staged'|'rolled_back'|'voided'|'approved';
  canonicalRowStates:readonly {state:string;invitationId:string|null}[];
  rowCount:number;
}):boolean {
  return input.status==='staged'&&input.rowCount>=1&&
    input.canonicalRowStates.length===input.rowCount&&
    input.canonicalRowStates.every(r=>r.state==='pending'&&r.invitationId===null);
}
