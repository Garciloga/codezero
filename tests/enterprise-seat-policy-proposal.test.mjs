import test from 'node:test';
import assert from 'node:assert/strict';
import {auditEnterpriseSeatProposal,previewEnterpriseSeatIncrease} from '../lib/enterprise-seat-policy-proposal.ts';

const org='org-alpha',other='org-beta',now=1000000;
const contract={organizationId:org,state:'active',verifiedByServer:true,contractedSeats:5,validUntilEpochMs:now+100000};
const members=[
 {organizationId:org,userId:'a',status:'active',role:'owner'},
 {organizationId:org,userId:'b',status:'active',role:'employee'},
 {organizationId:org,userId:'c',status:'invited',role:'employee'},
 {organizationId:other,userId:'z',status:'active',role:'owner'}
];
const input={organizationId:org,contract,memberships:members,assignments:[
 {organizationId:org,userId:'a',modules:['workforce_pro']},
 {organizationId:org,userId:'b',modules:['workforce_pro']},
],proposedModules:['workforce_pro'],nowEpochMs:now};

test('tenant audit counts only active scoped employees and remains explicitly read only',()=>{
 const r=auditEnterpriseSeatProposal(input);
 assert.equal(r.activeMembers,2);
 assert.equal(r.uniqueAssignedMembers,2);
 assert.equal(r.unassignedSeats,3);
 assert.equal(r.overCapacity,false);
 assert.deepEqual(r.uncontractedModules,[]);
 assert.equal(r.canProvision,false);
});
test('cross-tenant and invited employee assignments never count as valid capacity',()=>{
 const r=auditEnterpriseSeatProposal({...input,assignments:[
  ...input.assignments,{organizationId:other,userId:'z',modules:['workforce_pro']},
  {organizationId:org,userId:'c',modules:['workforce_pro']},
 ]});
 assert.deepEqual(r.crossTenantAssignmentUsers,['z']);
 assert.deepEqual(r.invalidAssignmentUsers,['c']);
 assert.equal(r.uniqueAssignedMembers,2);
 assert.equal(r.canProvision,false);
});
test('module not part of proposal is flagged without granting access',()=>{
 const r=auditEnterpriseSeatProposal({...input,assignments:[{organizationId:org,userId:'a',modules:['nara_copilot']}]});
 assert.deepEqual(r.uncontractedModules,['nara_copilot']);
});
test('invalid and expired contracts fail closed',()=>{
 for(const c of [null,{...contract,verifiedByServer:false},{...contract,organizationId:other},{...contract,state:'expired'},{...contract,validUntilEpochMs:now}])
  assert.throws(()=>auditEnterpriseSeatProposal({...input,contract:c}),/VERIFIED_ACTIVE_CONTRACT_REQUIRED/);
});
test('overcapacity and duplicate assignments are detected',()=>{
 const m=Array.from({length:6},(_,i)=>({organizationId:org,userId:String(i),status:'active',role:'employee'}));
 const r=auditEnterpriseSeatProposal({...input,memberships:m,assignments:[]});
 assert.equal(r.overCapacity,true);
 assert.throws(()=>auditEnterpriseSeatProposal({...input,assignments:[...input.assignments,input.assignments[0]]}),/DUPLICATE_ASSIGNMENT/);
});
test('seat increase is annual reference only and never invents Stripe proration',()=>{
 const r=previewEnterpriseSeatIncrease({organizationId:org,currentSeats:5,requestedSeats:8,quote:{base:'enterprise',bundle:'complete'}});
 assert.equal(r.addedSeats,3);
 assert.equal(r.currentAnnualCents,480000);
 assert.equal(r.targetAnnualCents,768000);
 assert.equal(r.annualDeltaCents,288000);
 assert.equal(r.prorationCents,null);
 assert.equal(r.executesBilling,false);
 assert.equal(r.requiresCustomerConsent,true);
 assert.equal(r.requiresOwnerCommercialApproval,true);
 assert.throws(()=>previewEnterpriseSeatIncrease({organizationId:org,currentSeats:5,requestedSeats:5,quote:{base:'enterprise'}}),/INVALID_SEAT_INCREASE/);
});
