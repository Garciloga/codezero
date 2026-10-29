import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {loadTs} from './helpers/load-typescript.mjs';

const {previewStaffImport}=loadTs('lib/future-modules/bulk-import.ts');
const {previewFingerprint,previewFingerprintPayload}=loadTs('lib/future-modules/bulk-import-plan.ts');
const {planApprovedImportStaging,canRollbackUnqueuedStage}=
  loadTs('lib/future-modules/evolution-import-stage.ts');
const org='11111111-1111-4111-8111-111111111111';
const actor='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const batch='33333333-3333-4333-8333-333333333333';
const rows=[
  {externalEmployeeId:'e001',email:'A@Example.com',teamCode:'SALES',positionKey:'account_manager'},
  {externalEmployeeId:'e002',email:'b@example.com',teamCode:'SUPPORT',positionKey:'customer_success'},
];
function fixture(){
 const preview=previewStaffImport({organizationId:org,rows});
 assert.equal(preview.ok,true);
 assert.equal(preview.value.errors.length,0);
 return {
   rows:rows.map(r=>({...r})),
   scope:{organizationId:org,actorId:actor,role:'owner',active:true,
     availableSeats:2,checkedAt:'2026-10-29T14:00:00Z'},
   approved:{organizationId:org,batchId:batch,fingerprint:previewFingerprint(preview.value),
     rowCount:2,revision:2,status:'approved',expiresAt:'2026-10-29T15:00:00Z'},
   activeTeamNames:['SALES','SUPPORT'],
   publishedPositionKeys:['account_manager','customer_success'],
 };
}
test('DB-compatible preimage uses SHA256 exact UTF8 bytes, not HTTP-supplied hash',()=>{
 const input=fixture(),preview=previewStaffImport({organizationId:org,rows:input.rows});
 const payload=previewFingerprintPayload(preview.value);
 assert.equal(createHash('sha256').update(payload).digest('hex'),input.approved.fingerprint);
 assert.deepEqual(JSON.parse(payload).rows[0],[0,'e001','a@example.com','SALES','account_manager']);
});
test('approved plan stages canonical learner only; no role grants, mail or job-title inference',()=>{
 const r=planApprovedImportStaging(fixture());
 assert.equal(r.ok,true);
 assert.equal(r.value.rowCount,2);
 assert.deepEqual(r.value.canonicalRows,[
  {email:'a@example.com',role:'learner',display_name:null,job_title:null,team:'SALES',reports_to_email:null},
  {email:'b@example.com',role:'learner',display_name:null,job_title:null,team:'SUPPORT',reports_to_email:null},
 ]);
 assert.equal(r.value.writeEnabled,false);
 assert.equal(r.value.invitationsSent,0);
 assert.equal(r.value.requiresDbCommit,true);
});
test('unpublished professional position blocks whole imported batch',()=>{
 const f=fixture();f.publishedPositionKeys=['account_manager'];
 assert.deepEqual(planApprovedImportStaging(f),{ok:false,reason:'UNKNOWN_POSITION'});
});
test('position and external key are linked without claiming job title or assigning training',()=>{
 const p=planApprovedImportStaging(fixture());
 assert.equal(p.ok,true);
 assert.deepEqual(p.value.positionLinks,[
  {externalEmployeeId:'e001',email:'a@example.com',teamCode:'SALES',positionKey:'account_manager'},
  {externalEmployeeId:'e002',email:'b@example.com',teamCode:'SUPPORT',positionKey:'customer_success'},
 ]);
 assert.equal(p.value.canonicalRows.every(r=>r.role==='learner'&&r.job_title===null),true);
});
test('no cross-tenant staging even with valid approval hash',()=>{
 const f=fixture();f.scope.organizationId='22222222-2222-4222-8222-222222222222';
 assert.deepEqual(planApprovedImportStaging(f),{ok:false,reason:'TENANT_MISMATCH'});
});
test('manager or revoked membership never stages',()=>{
 const f=fixture();f.scope.role='manager';
 assert.deepEqual(planApprovedImportStaging(f),{ok:false,reason:'FORBIDDEN'});
 f.scope.role='owner';f.scope.active=false;
 assert.deepEqual(planApprovedImportStaging(f),{ok:false,reason:'FORBIDDEN'});
});
test('stale payload, unapproved status, changed revision and expired batch are rejected',()=>{
 const f=fixture();f.rows[0].positionKey='admin';
 assert.equal(planApprovedImportStaging(f).reason,'STALE_PREVIEW');
 const g=fixture();g.approved.status='prepared';
 assert.equal(planApprovedImportStaging(g).reason,'NOT_APPROVED');
 g.approved.status='approved';g.approved.revision=3;
 assert.equal(planApprovedImportStaging(g).reason,'NOT_APPROVED');
 const h=fixture();h.scope.checkedAt='2026-10-29T16:00:00Z';
 assert.equal(planApprovedImportStaging(h).reason,'EXPIRED');
});
test('missing team name or insufficient seats are rejected rather than silently skipped',()=>{
 const f=fixture();f.activeTeamNames=['SALES'];
 assert.equal(planApprovedImportStaging(f).reason,'TEAM_MAPPING_REQUIRED');
 f.activeTeamNames=['SALES','SUPPORT'];f.scope.availableSeats=1;
 assert.equal(planApprovedImportStaging(f).reason,'CAPACITY_CHANGED');
});
test('duplicate employee external ID or email invalidates entire batch',()=>{
 const f=fixture();f.rows[1].externalEmployeeId='e001';
 assert.equal(planApprovedImportStaging(f).reason,'INVALID_INPUT');
 const g=fixture();g.rows[1].email='A@example.com';
 assert.equal(planApprovedImportStaging(g).reason,'INVALID_INPUT');
});
test('rollback only pending complete canonical staging without any invitations',()=>{
 const pending=[{state:'pending',invitationId:null},{state:'pending',invitationId:null}];
 assert.equal(canRollbackUnqueuedStage({status:'staged',canonicalRowStates:pending,rowCount:2}),true);
 assert.equal(canRollbackUnqueuedStage({status:'approved',canonicalRowStates:pending,rowCount:2}),false);
 assert.equal(canRollbackUnqueuedStage({status:'staged',canonicalRowStates:pending,rowCount:3}),false);
 assert.equal(canRollbackUnqueuedStage({status:'staged',canonicalRowStates:[pending[0],{state:'queued',invitationId:null}],rowCount:2}),false);
 assert.equal(canRollbackUnqueuedStage({status:'staged',canonicalRowStates:[pending[0],{state:'pending',invitationId:batch}],rowCount:2}),false);
});
