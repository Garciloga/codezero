/**
 * Q05 C / Q06 B / Q07 C — synthetic demo-only policy, NO public API.
 * The verified grant MUST come from server-side RLS-protected database reads,
 * never from a claim, user_metadata, browser body, or unvalidated JWT.
 * All user IDs here are synthetic test fixtures. There are no production writes.
 */
export type ManagerGrant = {
  organizationId:string;
  managerId:string;
  learnerId:string;
  active:boolean;
  canViewEvidence:boolean;
  canAuthorizeReset:boolean;
  grantVersion:number;
};
export type DemoScope={organizationId:string;learnerId:string;runId:string;epoch:number};
export type ResetApproval={
  requestId:string;runId:string;organizationId:string;learnerId:string;
  requestedBy:string;managerId:string;grantVersion:number;
  requestedAt:string;approvedAt:string;expiresAt:string;
  status:"approved";
};
export type ResetReceipt={
  requestId:string;runId:string;organizationId:string;learnerId:string;
  oldEpoch:number;newEpoch:number;approvedBy:string;executedAt:string;
  auditOnly:true;
};
export function managerMayReadAssigned(
  viewerId:string,organizationId:string,learnerId:string,grant:ManagerGrant|null
):boolean{
  return Boolean(viewerId&&organizationId&&learnerId&&grant&&grant.active
    &&grant.organizationId===organizationId
    &&grant.managerId===viewerId&&grant.learnerId===learnerId
    &&grant.canViewEvidence===true);
}
const dateMs=(iso:string)=>{const n=Date.parse(iso);if(!Number.isFinite(n))throw Error("INVALID_RESET_TIMESTAMP");return n;};
const validId=(v:string)=>typeof v==="string"&&/^[a-zA-Z0-9_-]{3,100}$/.test(v);
export function approveDemoReset(input:{
  scope:DemoScope;requestId:string;requestedBy:string;managerId:string;
  grant:ManagerGrant|null;requestedAt:string;approvedAt:string;
  expiresAt:string;
}):ResetApproval {
 const {scope,requestId,requestedBy,managerId,grant,requestedAt,approvedAt,expiresAt}=input;
 if(![scope.organizationId,scope.learnerId,scope.runId,requestId,requestedBy,managerId].every(validId))
  throw Error("INVALID_RESET_IDENTITY");
 if(!Number.isSafeInteger(scope.epoch)||scope.epoch<0)throw Error("INVALID_RESET_EPOCH");
 if(requestedBy!==scope.learnerId)throw Error("RESET_REQUESTER_MUST_OWN_RUN");
 if(requestedBy===managerId||!managerMayReadAssigned(managerId,scope.organizationId,scope.learnerId,grant)
   ||!grant?.canAuthorizeReset||!Number.isSafeInteger(grant.grantVersion)||grant.grantVersion<1)
  throw Error("MANAGER_RESET_PERMISSION_REQUIRED");
 const requestTime=dateMs(requestedAt),approvalTime=dateMs(approvedAt),expiry=dateMs(expiresAt);
 if(approvalTime<requestTime||approvalTime-requestTime>7*86400000
    ||expiry<=approvalTime||expiry-approvalTime>24*3600000)
  throw Error("INVALID_RESET_APPROVAL_WINDOW");
 return {requestId,runId:scope.runId,organizationId:scope.organizationId,
  learnerId:scope.learnerId,requestedBy,managerId,grantVersion:grant.grantVersion,
  requestedAt,approvedAt,expiresAt,status:"approved"};
}
/**
 * Authorizations are one-shot and bound to a particular org, learner and run.
 * The caller must record the receipt in an append-only DB transaction and
 * reset to a fresh epoch atomically to prevent concurrent double-execution.
 */
export function executeApprovedDemoReset(input:{
 scope:DemoScope;approval:ResetApproval;currentGrant:ManagerGrant|null;
 executedAt:string;consumedRequestIds:readonly string[];
}):{scope:DemoScope;receipt:ResetReceipt}{
 const {scope,approval,currentGrant,executedAt,consumedRequestIds}=input;
 if(consumedRequestIds.includes(approval.requestId))throw Error("RESET_ALREADY_CONSUMED");
 if(approval.status!=="approved" || approval.organizationId!==scope.organizationId
    || approval.learnerId!==scope.learnerId || approval.runId!==scope.runId
    || approval.requestedBy!==scope.learnerId
    || !managerMayReadAssigned(approval.managerId,scope.organizationId,scope.learnerId,currentGrant)
    || !currentGrant?.canAuthorizeReset || currentGrant.grantVersion!==approval.grantVersion)
  throw Error("RESET_APPROVAL_SCOPE_OR_GRANT_REVOKED");
 const time=dateMs(executedAt);
 if(time<dateMs(approval.approvedAt)||time>=dateMs(approval.expiresAt))throw Error("RESET_APPROVAL_EXPIRED");
 if(!Number.isSafeInteger(scope.epoch)||scope.epoch<0||scope.epoch===Number.MAX_SAFE_INTEGER)
  throw Error("INVALID_RESET_EPOCH");
 const nextScope={...scope,epoch:scope.epoch+1};
 return {scope:nextScope,receipt:{requestId:approval.requestId,
  runId:scope.runId,organizationId:scope.organizationId,learnerId:scope.learnerId,
  oldEpoch:scope.epoch,newEpoch:nextScope.epoch,approvedBy:approval.managerId,
  executedAt,auditOnly:true}};
}
