import test from 'node:test';
import assert from 'node:assert/strict';
import {planCorporateAssignments} from '../lib/detroid/corporate-assignment-plan.ts';
const digest='f'.repeat(64);
const member=(userId,patch={})=>({userId,organizationId:'corp-a',active:true,eligible:true,teamIds:['team-1'],...patch});
const initial=()=>({organizationId:'corp-a',campaignId:'campaign-1',teamId:'team-1',requestId:'request-1',
 actor:{id:'leader',organizationId:'corp-a',active:true,canAssign:true},
 scenario:{id:'case-a',version:3,organizationId:'corp-a',state:'published',digest,publishedAt:'2026-10-20T09:00:00.000Z'},
 availableFrom:'2026-10-26T10:00:00.000Z',dueAt:'2026-11-08T10:00:00.000Z',
 members:[member('z-user'),member('a-user')],recipientIds:['z-user','a-user'],existing:[]});

test('plans a deterministic tenant-scoped batch with stable recipient keys',()=>{
 const input=initial(),original=structuredClone(input);
 const plan=planCorporateAssignments(input);
 assert.deepEqual(plan.operations.map(r=>r.userId),['a-user','z-user']);
 assert.deepEqual(plan.operations.map(r=>r.idempotencyKey),['corp-a:campaign-1:a-user','corp-a:campaign-1:z-user']);
 assert.equal(plan.requested,2);
 assert.equal(plan.requiresAtomicWrite,true);assert.equal(plan.grantsAccess,false);
 assert.equal(JSON.stringify(input),JSON.stringify(original));
 assert.deepEqual(planCorporateAssignments({...input,recipientIds:input.recipientIds.toReversed()}),plan);
});

test('retries are idempotent on existing active and completed assignments',()=>{
 const input=initial();input.existing=[
  {organizationId:'corp-a',campaignId:'campaign-1',userId:'a-user',scenarioId:'case-a',scenarioVersion:3,status:'active'},
  {organizationId:'corp-a',campaignId:'campaign-1',userId:'z-user',scenarioId:'case-a',scenarioVersion:3,status:'completed'}];
 const plan=planCorporateAssignments(input);
 assert.equal(plan.operations.length,0);assert.equal(plan.alreadyAssigned,2);
});

test('revoked assignments never silently reactivate',()=>{
 const input=initial();input.existing=[{organizationId:'corp-a',campaignId:'campaign-1',userId:'a-user',scenarioId:'case-a',scenarioVersion:3,status:'revoked'}];
 const plan=planCorporateAssignments(input);
 assert.equal(plan.requiresManualReview,1);assert.equal(plan.operations.length,1);
 assert.equal(plan.operations[0].userId,'z-user');
});

test('same campaign cannot silently switch an already-assigned scenario version',()=>{
 const input=initial();input.existing=[{organizationId:'corp-a',campaignId:'campaign-1',userId:'z-user',scenarioId:'case-a',scenarioVersion:2,status:'active'}];
 assert.throws(()=>planCorporateAssignments(input),/ASSIGNMENT_CAMPAIGN_VERSION_CONFLICT/);
});

test('rejects inactive, unauthorized, off-tenant or cross-team assignment',()=>{
 const input=initial();
 for(const actor of [{...input.actor,canAssign:false},{...input.actor,active:false},{...input.actor,organizationId:'corp-b'}])
  assert.throws(()=>planCorporateAssignments({...input,actor}),/ASSIGNMENT_ACCESS_DENIED/);
 for(const change of [{active:false},{eligible:false},{teamIds:['different']},{organizationId:'corp-b'}]){
  const members=[member('z-user',change),member('a-user')];
  assert.throws(()=>planCorporateAssignments({...input,members}),/ASSIGNMENT_INVALID_ROSTER|ASSIGNMENT_RECIPIENT_NOT_ELIGIBLE/);
 }
 assert.throws(()=>planCorporateAssignments({...input,recipientIds:['outside-user']}),/ASSIGNMENT_RECIPIENT_NOT_ELIGIBLE/);
});

test('unpublished and archived scenarios cannot be assigned',()=>{
 const input=initial();
 for(const state of ['draft','in_review','archived'])
  assert.throws(()=>planCorporateAssignments({...input,scenario:{...input.scenario,state}}),/ASSIGNMENT_SCENARIO_UNAVAILABLE/);
 for(const patch of [{digest:'invalid'},{version:0},{organizationId:'corp-b'},{publishedAt:null}])
  assert.throws(()=>planCorporateAssignments({...input,scenario:{...input.scenario,...patch}}),/ASSIGNMENT_SCENARIO_UNAVAILABLE/);
});

test('rejects invalid assignment windows instead of normalizing them silently',()=>{
 const input=initial();
 for(const patch of [{dueAt:input.availableFrom},{availableFrom:'2026-10-19T10:00:00.000Z'},
  {availableFrom:'2026-02-30T10:00:00.000Z'},{dueAt:'2026-11-8T10:00:00Z'}])
  assert.throws(()=>planCorporateAssignments({...input,...patch}),/ASSIGNMENT_INVALID_WINDOW/);
 assert.equal(planCorporateAssignments({...input,dueAt:null}).operations.length,2);
});

test('duplicate roster, recipient, or ledger entries reject the entire batch',()=>{
 const input=initial();
 assert.throws(()=>planCorporateAssignments({...input,recipientIds:['z-user','z-user']}),/ASSIGNMENT_INVALID_RECIPIENT/);
 assert.throws(()=>planCorporateAssignments({...input,members:[...input.members,input.members[0]]}),/ASSIGNMENT_INVALID_ROSTER/);
 const prior={organizationId:'corp-a',campaignId:'campaign-1',userId:'z-user',scenarioId:'case-a',scenarioVersion:3,status:'active'};
 assert.throws(()=>planCorporateAssignments({...input,existing:[prior,prior]}),/ASSIGNMENT_INVALID_LEDGER/);
 assert.throws(()=>planCorporateAssignments({...input,existing:[{...prior,campaignId:'campaign-other'}]}),/ASSIGNMENT_INVALID_LEDGER/);
});

test('untrusted batch size limits and malformed identifiers fail closed',()=>{
 const input=initial();
 assert.throws(()=>planCorporateAssignments({...input,recipientIds:Array.from({length:201},(_,i)=>'u'+i)}),/ASSIGNMENT_INVALID_BATCH/);
 assert.throws(()=>planCorporateAssignments({...input,requestId:'unsafe:a'}),/ASSIGNMENT_INVALID_CONTEXT/);
 assert.throws(()=>planCorporateAssignments({...input,members:[member('z-user',{teamIds:['team-1','team-1']}),member('a-user')]}),/ASSIGNMENT_INVALID_ROSTER/);
});

test('empty authorized team batch is a no-op, never a completion certificate',()=>{
 const input=initial();const plan=planCorporateAssignments({...input,recipientIds:[]});
 assert.deepEqual(plan.operations,[]);assert.equal(plan.requested,0);
 for(const field of ['certificate','competencyLevel','jobFit','evaluation','employability'])assert.equal(Object.hasOwn(plan,field),false);
});
