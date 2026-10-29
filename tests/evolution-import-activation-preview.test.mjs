// Authored for the FINAL QA gate. DO NOT execute during incremental builds.
import test from 'node:test';
import assert from 'node:assert/strict';
import {loadTs} from './helpers/load-typescript.mjs';

const {parseActivationReadiness}=loadTs(
 'lib/future-modules/activation-readiness-contract.ts'
);
const batch='88888888-8888-4888-8888-888888888888';
const pending=[
 'ACCOUNT_ACCEPTANCE_REQUIRED','POSITION_ASSIGNMENT_PENDING',
 'ACTIVATION_WORKER_DISABLED',
];
const valid=()=>({
 batchId:batch,rowCount:6,availableSeatsSnapshot:7,
 reviewApproved:true,reviewValid:true,
 contractValid:true,capacitySufficient:true,
 readyForFutureWorkflow:true,activationEnabled:false,
 invitationsSent:0,accountsCreated:0,positionsAssigned:0,seatsReserved:0,
 groupThreshold:5,positionGroups:[{positionKey:'customer_success',count:5}],
 blockers:pending,
});
test('valid future-workflow preview remains explicitly non-activating',()=>{
 const view=parseActivationReadiness(valid(),batch);
 assert.equal(view.readyForFutureWorkflow,true);
 assert.equal(view.activationEnabled,false);
 assert.equal(view.accountsCreated,0);
 assert.equal(view.invitationsSent,0);
 assert.equal(view.positionsAssigned,0);
 assert.equal(view.seatsReserved,0);
});
test('unknown or missing blockers fail closed',()=>{
 const a=valid();a.blockers=['CUSTOM_BLOCKER',...pending];
 assert.equal(parseActivationReadiness(a,batch),null);
 const b=valid();b.blockers=pending.slice(1);
 assert.equal(parseActivationReadiness(b,batch),null);
});
test('small position groups, duplicate blockers and bad IDs are rejected',()=>{
 const a=valid();a.positionGroups=[{positionKey:'customer_success',count:4}];
 assert.equal(parseActivationReadiness(a,batch),null);
 const b=valid();b.blockers=[...pending,pending[0]];
 assert.equal(parseActivationReadiness(b,batch),null);
 assert.equal(parseActivationReadiness(valid(),'not-a-uuid'),null);
});
test('missing handoff approval cannot be labeled ready',()=>{
 const a=valid();a.reviewApproved=false;a.readyForFutureWorkflow=false;
 a.blockers=['HANDOFF_NOT_APPROVED',...pending];
 assert.equal(parseActivationReadiness(a,batch)?.readyForFutureWorkflow,false);
 a.readyForFutureWorkflow=true;
 assert.equal(parseActivationReadiness(a,batch),null);
});
test('stale snapshot or inadequate capacity blocks planning',()=>{
 const a=valid();a.reviewValid=false;a.readyForFutureWorkflow=false;
 a.blockers=['STAGING_CHANGED',...pending];
 assert.equal(parseActivationReadiness(a,batch)?.readyForFutureWorkflow,false);
 const b=valid();b.availableSeatsSnapshot=1;b.capacitySufficient=false;
 b.readyForFutureWorkflow=false;b.blockers=['CAPACITY_CHANGED',...pending];
 assert.equal(parseActivationReadiness(b,batch)?.capacitySufficient,false);
});
test('duplicate or impossible aggregate group totals are not exposed',()=>{
 const a=valid();a.positionGroups=[
  {positionKey:'customer_success',count:5},{positionKey:'customer_success',count:5},
 ];
 assert.equal(parseActivationReadiness(a,batch),null);
 const b=valid();b.positionGroups=[{positionKey:'customer_success',count:7}];
 assert.equal(parseActivationReadiness(b,batch),null);
});
test('contradictory blockers cannot overstate a readiness snapshot',()=>{
 const a=valid();a.blockers=['HANDOFF_NOT_APPROVED',...pending];
 assert.equal(parseActivationReadiness(a,batch),null);
 const b=valid();b.contractValid=false;b.capacitySufficient=false;
 b.readyForFutureWorkflow=false;b.blockers=['CAPACITY_CHANGED',...pending];
 assert.equal(parseActivationReadiness(b,batch),null);
});
test('contract disabled or account writer flag is not allowed to become true',()=>{
 const a=valid();a.contractValid=false;a.capacitySufficient=false;
 a.readyForFutureWorkflow=false;
 a.blockers=['CONTRACT_UNAVAILABLE',...pending];
 assert.equal(parseActivationReadiness(a,batch)?.contractValid,false);
 const b=valid();b.activationEnabled=true;
 assert.equal(parseActivationReadiness(b,batch),null);
 const c=valid();c.seatsReserved=1;
 assert.equal(parseActivationReadiness(c,batch),null);
});
