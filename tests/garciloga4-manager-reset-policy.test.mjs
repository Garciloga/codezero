import test from "node:test";
import assert from "node:assert/strict";
import {approveDemoReset,executeApprovedDemoReset,managerMayReadAssigned} from "../lib/garciloga4-manager-reset-policy.ts";
const scope={organizationId:"org_Faro",learnerId:"learner_Luis",runId:"run_Faro01",epoch:2};
const grant={organizationId:scope.organizationId,managerId:"manager_Ana",learnerId:scope.learnerId,
 active:true,canViewEvidence:true,canAuthorizeReset:true,grantVersion:4};
const approve=(overrides={})=>approveDemoReset({
 scope,requestId:"reset_Sample01",requestedBy:scope.learnerId,managerId:grant.managerId,grant,
 requestedAt:"2026-10-12T12:00:00Z",approvedAt:"2026-10-12T13:00:00Z",
 expiresAt:"2026-10-13T12:00:00Z",...overrides});
test("Q06: delegated manager sees evidence only with scoped active explicit grant",()=>{
 assert.equal(managerMayReadAssigned(grant.managerId,scope.organizationId,scope.learnerId,grant),true);
 assert.equal(managerMayReadAssigned("manager_Foreign",scope.organizationId,scope.learnerId,grant),false);
 assert.equal(managerMayReadAssigned(grant.managerId,"org_Other",scope.learnerId,grant),false);
 assert.equal(managerMayReadAssigned(grant.managerId,scope.organizationId,"learner_Other",grant),false);
 assert.equal(managerMayReadAssigned(grant.managerId,scope.organizationId,scope.learnerId,{...grant,active:false}),false);
 assert.equal(managerMayReadAssigned(grant.managerId,scope.organizationId,scope.learnerId,{...grant,canViewEvidence:false}),false);
});
test("Q07: manager-authorized reset advances only the own synthetic run epoch, preserves audit",()=>{
 const approval=approve();
 const result=executeApprovedDemoReset({scope,approval,currentGrant:grant,
 executedAt:"2026-10-12T14:00:00Z",consumedRequestIds:[]});
 assert.equal(result.scope.epoch,3);
 assert.equal(scope.epoch,2);
 assert.equal(result.receipt.approvedBy,grant.managerId);
 assert.equal(result.receipt.oldEpoch,2);
 assert.equal(result.receipt.newEpoch,3);
 assert.equal(result.receipt.auditOnly,true);
 assert.equal(JSON.stringify(result.receipt).includes("justification"),false);
 assert.throws(()=>executeApprovedDemoReset({scope,approval,currentGrant:grant,
  executedAt:"2026-10-12T14:00:00Z",consumedRequestIds:[approval.requestId]}),/RESET_ALREADY_CONSUMED/);
});
test("Q07: cross-tenant, revoked, unauthorized, self-manager and late approval all fail closed",()=>{
 assert.throws(()=>approve({managerId:scope.learnerId}),/MANAGER_RESET_PERMISSION_REQUIRED/);
 assert.throws(()=>approve({grant:{...grant,active:false}}),/MANAGER_RESET_PERMISSION_REQUIRED/);
 assert.throws(()=>approve({grant:{...grant,canAuthorizeReset:false}}),/MANAGER_RESET_PERMISSION_REQUIRED/);
 assert.throws(()=>approve({requestedBy:"learner_Other"}),/RESET_REQUESTER_MUST_OWN_RUN/);
 assert.throws(()=>approve({scope:{...scope,organizationId:"org_Another"}}),/MANAGER_RESET_PERMISSION_REQUIRED/);
 assert.throws(()=>approve({approvedAt:"2026-10-20T13:00:00Z",expiresAt:"2026-10-21T13:00:00Z"}),/INVALID_RESET_APPROVAL_WINDOW/);
 const approval=approve();
 for(const altered of [
  {...scope,runId:"run_Another"},
  {...scope,organizationId:"org_Another"},
  {...scope,learnerId:"learner_Another"}
 ]){
   assert.throws(()=>executeApprovedDemoReset({scope:altered,approval,currentGrant:grant,
    executedAt:"2026-10-12T14:00:00Z",consumedRequestIds:[]}),/RESET_APPROVAL_SCOPE_OR_GRANT_REVOKED/);
 }
 assert.throws(()=>executeApprovedDemoReset({scope,approval,currentGrant:{...grant,grantVersion:5},
 executedAt:"2026-10-12T14:00:00Z",consumedRequestIds:[]}),/RESET_APPROVAL_SCOPE_OR_GRANT_REVOKED/);
 assert.throws(()=>executeApprovedDemoReset({scope,approval,currentGrant:null,
 executedAt:"2026-10-12T14:00:00Z",consumedRequestIds:[]}),/RESET_APPROVAL_SCOPE_OR_GRANT_REVOKED/);
 assert.throws(()=>executeApprovedDemoReset({scope,approval,currentGrant:grant,
 executedAt:"2026-10-13T12:00:00Z",consumedRequestIds:[]}),/RESET_APPROVAL_EXPIRED/);
});
